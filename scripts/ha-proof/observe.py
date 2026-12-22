"""Drive HA's public APIs and print only synthetic, selected evidence."""

import asyncio
from datetime import UTC, datetime
import json
from pathlib import Path
import secrets
import sys
from time import monotonic

from aiohttp import ClientError, ClientSession, ClientTimeout

BASE = "http://127.0.0.1:8123"
PROOF = Path("/proof")
DOMAIN = "homekit_controller"
ATTRIBUTES = ("friendly_name", "device_class", "unit_of_measurement", "in_use")
FRESH = ["25", "59", "25", "unavailable", "on", "on", "on"]
RECOVERED = ["44", "60", "44", "unavailable", "off", "off", "off"]
DEVICES = ["Thermal Battery", "Tank Temp", "Tank Temp", "Hot Water Temp",
           "Water Flow", "Heat Call", "Heat Pump"]
TYPES = ["sensor", "sensor", "sensor", "sensor", "switch", "binary_sensor", "switch"]
CLASSES = ["battery", "temperature", "battery", "temperature", None, "opening", None]


def report(stage, **details):
    print(json.dumps({"time": datetime.now(UTC).isoformat(), "stage": stage, **details}),
          flush=True)


async def wait(label, operation, timeout=60):
    end = monotonic() + timeout
    while monotonic() < end:
        if (result := await operation()):
            return result
        await asyncio.sleep(1)
    raise RuntimeError(f"Timed out waiting for {label}")


async def read_file(name):
    try:
        return json.loads((PROOF / name).read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return None


async def request(session, method, path, **kwargs):
    async with session.request(method, BASE + path, **kwargs) as response:
        if response.status >= 400:
            # Exclude bodies and paths containing runtime identifiers.
            raise RuntimeError(f"HA API returned HTTP {response.status}")
        return await response.json()


async def onboard(session):
    async def ready():
        try:
            await request(session, "GET", "/api/onboarding")
            return True
        except (ClientError, TimeoutError):
            return False

    await wait("HA onboarding", ready, timeout=150)
    account = await request(session, "POST", "/api/onboarding/users", json={
        "client_id": BASE + "/", "name": "Fixture Owner", "username": "fixture",
        "password": secrets.token_urlsafe(24), "language": "en",
    })
    return (await request(session, "POST", "/auth/token", data={
        "client_id": BASE + "/", "grant_type": "authorization_code",
        "code": account["auth_code"],
    }))["access_token"]


async def observe(session, socket, token):
    assert (await socket.receive_json())["type"] == "auth_required"
    await socket.send_json({"type": "auth", "access_token": token})
    auth = await socket.receive_json()
    assert auth["type"] == "auth_ok"
    report("HA ready", version=auth["ha_version"])
    message_id = 0

    async def ws(kind, **data):
        nonlocal message_id
        message_id += 1
        await socket.send_json({"id": message_id, "type": kind, **data})
        reply = await socket.receive_json()
        if reply.get("id") != message_id:
            raise RuntimeError(f"HA WebSocket response ID mismatch ({kind})")
        if kind == "ping" and reply.get("type") == "pong":
            return None
        if not reply.get("success"):
            raise RuntimeError(f"HA WebSocket command failed ({kind})")
        return reply.get("result")

    (PROOF / "start").touch()

    async def discovered():
        flows = await ws("config_entries/flow/progress")
        return next((flow for flow in flows if flow["handler"] == DOMAIN
                     and flow["context"]["source"] == "zeroconf"
                     and flow["context"].get("title_placeholders", {}).get("name", "")
                     .startswith("Harvest Proof Child")), None)

    flow = await wait("HomeKit Device Zeroconf discovery", discovered)
    path = "/api/config/config_entries/flow/" + flow["flow_id"]
    step = await request(session, "GET", path)
    assert step["step_id"] == "pair"
    pin = (PROOF / "pairing").read_text()
    # The first submission starts pair-setup. The next one verifies the code.
    result = await request(session, "POST", path, json={"pairing_code": pin})
    if result["type"] == "form" and result["step_id"] == "pair" and not result.get("errors"):
        result = await request(session, "POST", path, json={"pairing_code": pin})
    if result["type"] != "create_entry":
        raise RuntimeError("HA did not finish HomeKit Device pairing")
    entry = result["result"]["entry_id"]
    report("paired via Zeroconf", source=await read_file("source.json"))

    async def snapshot():
        devices = {item["id"]: item["name"] for item in await ws("config/device_registry/list")}
        rows = [item for item in await ws("config/entity_registry/list")
                if item["config_entry_id"] == entry
                and devices.get(item["device_id"]) in DEVICES
                and not item["entity_id"].startswith("button.")]
        states = {state["entity_id"]: state for state in await ws("get_states")}
        selected = sorted(({
            "device": devices.get(row["device_id"]), "entity": row["entity_id"],
            "state": states.get(row["entity_id"], {}).get("state"),
            "category": row["entity_category"], "disabled": row["disabled_by"],
            **{key: value for key, value in states.get(row["entity_id"], {}).get("attributes", {}).items()
               if key in ATTRIBUTES},
        } for row in rows), key=lambda row: (DEVICES.index(row["device"]),
             row.get("device_class") != "temperature", row["entity"]))
        return {
            "entities": [row for row in selected if row.get("device_class") != "problem"],
            "problem_diagnostics": {row["entity"]: row["state"] for row in selected
                                    if row.get("device_class") == "problem"},
        }

    async def entities():
        return (await snapshot())["entities"]

    def values(rows):
        return [row["state"] for row in rows or []]

    async def fresh():
        rows = await entities()
        return rows if values(rows) == FRESH else None

    try:
        initial = await wait("seven expected fresh entity states", fresh, timeout=30)
    except RuntimeError:
        report("fresh state mismatch", **await snapshot())
        raise
    assert [row["device"] for row in initial] == DEVICES
    assert [row["entity"].split(".")[0] for row in initial] == TYPES
    assert [row.get("device_class") for row in initial] == CLASSES
    assert [row.get("unit_of_measurement") for row in initial] == ["%", "°C", "%", "°C", None, None, None]
    assert initial[4]["in_use"] is True
    report("fresh", **await snapshot())

    for row in (initial[4], initial[6]):
        def selected(rows):
            return next(item for item in rows if item["entity"] == row["entity"])

        await ws("call_service", domain="switch", service="turn_off",
                 target={"entity_id": row["entity"]})
        immediate = selected(await entities())
        await asyncio.sleep(3)
        report("switch turn-off", immediate=immediate, after3s=selected(await entities()))

    async def stale_fault():
        # Keep the HA WebSocket active while the source clock runs down.
        await ws("ping")
        return await read_file("stale.json")

    stale = await wait("bridge stale fault", stale_fault, timeout=120)
    await asyncio.sleep(12)
    report("stale after 12 seconds", bridge=stale, **await snapshot())

    await request(session, "POST", f"/api/config/config_entries/entry/{entry}/reload")
    await asyncio.sleep(12)
    report("stale after integration reload", **await snapshot())

    (PROOF / "recover").touch()

    async def recovered():
        rows = await entities()
        return rows if values(rows) == RECOVERED and rows[4].get("in_use") is False else None

    try:
        latest = await wait("new observation in the same HA entities", recovered, timeout=330)
    except RuntimeError:
        report("recovery state mismatch", **await snapshot())
        raise
    assert [row["entity"] for row in latest] == [row["entity"] for row in initial]
    report("recovered", source=await read_file("recovery.json"), **await snapshot())


async def main():
    async with ClientSession(timeout=ClientTimeout(total=30)) as session:
        token = await onboard(session)
        session.headers["Authorization"] = "Bearer " + token
        async with session.ws_connect(BASE + "/api/websocket", receive_timeout=30) as socket:
            await observe(session, socket, token)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as error:
        # Keep unexpected exceptions from exposing request or pairing data.
        detail = f": {error}" if type(error) is RuntimeError else ""
        sys.exit(f"HA proof stopped ({type(error).__name__}){detail}")
