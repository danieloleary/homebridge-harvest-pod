"""Run a two-household synthetic Harv proof in disposable HA registries."""

import asyncio
import json
import logging
import shutil
from copy import deepcopy
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
from unittest.mock import patch

from homeassistant import bootstrap, config_entries, loader
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry, entity_registry


async def setup(root):
    hass = HomeAssistant(str(root))
    hass.config.skip_pip = True
    loader.async_setup(hass)
    hass.config_entries = config_entries.ConfigEntries(hass, {})
    await loader.async_get_custom_components(hass)
    await bootstrap.async_load_base_functionality(hass)
    await hass.config_entries.async_initialize()
    return hass


def identities(hass):
    registry = entity_registry.async_get(hass)
    return {
        registry.async_get(key).unique_id: key for key in hass.states.async_entity_ids()
    }


def state(hass, entry, field):
    return hass.states.get(identities(hass)[f"{entry.unique_id}_{field}"])


def unavailable(hass, entry):
    scoped = [
        hass.states.get(entity_id)
        for unique_id, entity_id in identities(hass).items()
        if unique_id.startswith(entry.unique_id + "_")
    ]
    assert len(scoped) == 7
    assert all(item.state == "unavailable" for item in scoped)


async def create(hass, config):
    flow = hass.config_entries.flow
    result = await flow.async_init("harvest_pod", context={"source": "user"})
    assert result["type"] == "form"
    return await flow.async_configure(result["flow_id"], config)


async def wire_errors(key):
    """Reject malformed, oversized and redirected local responses."""
    from aiohttp import web

    from custom_components.harvest_pod.cache import SnapshotError, read_snapshot

    responses = iter(
        [
            web.Response(
                body=b"synthetic-private-canary", content_type="application/json"
            ),
            web.Response(
                body=b'{"synthetic":false,"synthetic":true}',
                content_type="application/json",
            ),
            web.Response(body=b" " * 8193, content_type="application/json"),
            web.Response(status=302, headers={"Location": "/redirected"}),
        ]
    )
    redirected = False

    async def snapshot(_request):
        return next(responses)

    async def target(_request):
        nonlocal redirected
        redirected = True
        return web.Response()

    app = web.Application()
    app.router.add_get("/ha/v2/snapshot", snapshot)
    app.router.add_get("/redirected", target)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    try:
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        port = runner.addresses[0][1]
        for reason in ("invalid_snapshot",) * 3 + ("cache_unavailable",):
            try:
                await read_snapshot(port, key)
            except SnapshotError as error:
                assert str(error) == reason
            else:
                raise AssertionError("Invalid wire response accepted")
        assert not redirected
    finally:
        await runner.cleanup()


async def proof(root, process, a_config, b_config):
    async def command(value):
        process.stdin.write((value + "\n").encode())
        await process.stdin.drain()
        assert await process.stdout.readline() == b"ok\n"

    hass = await setup(root)

    # The flow must authenticate before assigning an identity or creating an entry.
    bad = await create(hass, {**a_config, "access_key": b_config["access_key"]})
    assert bad["type"] == "form" and bad["errors"]["base"] == "auth_denied"
    assert not hass.config_entries.async_entries("harvest_pod")
    result = await create(hass, a_config)
    assert result["type"] == "create_entry"
    first = result["result"]
    result = await create(hass, b_config)
    assert result["type"] == "create_entry"
    second = result["result"]
    duplicate = await create(hass, a_config)
    assert duplicate["type"] == "abort" and duplicate["reason"] == "already_configured"
    await hass.async_block_till_done()
    assert first.state == second.state == config_entries.ConfigEntryState.LOADED
    coordinator = first.runtime_data
    peer = second.runtime_data
    assert coordinator.update_interval.total_seconds() == 300
    assert peer.update_interval.total_seconds() == 300
    assert first.unique_id != second.unique_id
    # Both fixture households have the same device ID, so scope drives isolation.
    assert first.unique_id.split("_")[1] == second.unique_id.split("_")[1]

    ids = identities(hass)
    assert len(ids) == 14
    assert {key.split(".")[0] for key in ids.values()} == {"sensor", "binary_sensor"}
    devices = device_registry.async_get(hass)
    assert devices.async_get_device({("harvest_pod", first.unique_id)}) is not None
    assert devices.async_get_device({("harvest_pod", second.unique_id)}) is not None
    assert (
        devices.async_get_device({("harvest_pod", first.unique_id)}).id
        != devices.async_get_device({("harvest_pod", second.unique_id)}).id
    )
    assert state(hass, first, "ThermalBattery_percent").state == "32"
    assert state(hass, first, "HeatPump_running").state == "on"
    assert state(hass, first, "HeatCall_active").state == "on"
    assert state(hass, first, "WaterFlow_active").state == "off"
    assert state(hass, first, "HeatPump_watts").state == "879"
    assert state(hass, second, "ThermalBattery_percent").state == "0"
    assert state(hass, second, "HeatPump_watts").state == "0"
    assert state(hass, second, "WaterFlow_active").state == "on"
    for entry, source in ((first, "native"), (second, "logger-db")):
        entity = state(hass, entry, "ThermalBattery_percent")
        assert entity.attributes["synthetic"] is True
        assert entity.attributes["source"] == source
        assert entity.attributes["device_class"] == "battery"
        assert entity.attributes["unit_of_measurement"] == "%"
        assert entity.attributes["observed_at"]

    from custom_components.harvest_pod.cache import SnapshotError, validate_frame

    await wire_errors(a_config["access_key"])
    frame = coordinator.data
    for patch_fields in (
        {"schemaVersion": 3},
        {"synthetic": False},
        {"observedAtMs": 10**400},
        {"observedAtMs": frame["observedAtMs"] + 30_000},
        {"source": "unknown"},
        {"status": "dead"},
        {"values": {}},
        {"householdId": second.unique_id.split("_")[0]},
    ):
        invalid = deepcopy(frame)
        invalid.update(patch_fields)
        try:
            validate_frame(invalid, first.unique_id)
        except SnapshotError:
            pass
        else:
            raise AssertionError("Invalid snapshot accepted")

    # A valid key for another household must still fail the existing entry's pin.
    coordinator.port, coordinator.key = b_config["port"], b_config["access_key"]
    await coordinator.async_refresh()
    unavailable(hass, first)
    assert state(hass, second, "ThermalBattery_percent").state == "0"
    coordinator.port, coordinator.key = a_config["port"], a_config["access_key"]
    await coordinator.async_refresh()
    assert state(hass, first, "ThermalBattery_percent").state == "32"

    # Duplicate reads preserve the observation deadline even without a cache poll.
    observed = state(hass, first, "ThermalBattery_percent").attributes["observed_at"]
    offset = (frame["observedAtMs"] + 899_700) / 1000 - monotonic()

    def clock():
        return monotonic() + offset

    with (
        patch("custom_components.harvest_pod.cache.time", clock),
        patch("custom_components.harvest_pod.time", clock),
    ):
        await coordinator.async_refresh()
        assert coordinator.last_update_success
        assert (
            state(hass, first, "ThermalBattery_percent").attributes["observed_at"]
            == observed
        )
        await asyncio.sleep(0.4)
        unavailable(hass, first)
        await coordinator.async_refresh()
        unavailable(hass, first)
    assert state(hass, second, "ThermalBattery_percent").state == "0"

    await command("missing")
    await coordinator.async_refresh()
    assert state(hass, first, "TankTemp_fahrenheit").state == "unavailable"
    assert state(hass, first, "HeatCall_active").state == "unavailable"
    assert state(hass, first, "HeatPump_watts").state == "0"
    assert state(hass, first, "HeatPump_running").state == "off"
    await command("withdraw")
    await coordinator.async_refresh()
    unavailable(hass, first)
    assert state(hass, second, "WaterFlow_active").state == "on"
    await command("recover")
    await coordinator.async_refresh()
    assert state(hass, first, "HeatPump_running").state == "on"
    assert await hass.config_entries.async_reload(first.entry_id)
    assert coordinator.cancel_expiry is None
    assert identities(hass) == ids

    # Stop and start a second HA instance using the same disposable registries.
    for entry in (first, second):
        assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_stop(force=True)
    hass = await setup(root)
    first = hass.config_entries.async_get_entry(first.entry_id)
    second = hass.config_entries.async_get_entry(second.entry_id)
    for entry in (first, second):
        if entry.state == config_entries.ConfigEntryState.NOT_LOADED:
            assert await hass.config_entries.async_setup(entry.entry_id)
        assert entry.state == config_entries.ConfigEntryState.LOADED
    await hass.async_block_till_done()
    assert identities(hass) == ids

    await command("revoke")
    await first.runtime_data.async_refresh()
    unavailable(hass, first)
    await second.runtime_data.async_refresh()
    assert state(hass, second, "ThermalBattery_percent").state == "0"
    for entry in (first, second):
        runtime = entry.runtime_data
        assert await hass.config_entries.async_unload(entry.entry_id)
        assert runtime.cancel_expiry is None
        assert entry.state == config_entries.ConfigEntryState.NOT_LOADED
    assert all(
        hass.states.get(key).state == "unavailable"
        for key in hass.states.async_entity_ids()
    )
    await hass.async_stop(force=True)


async def run(root, logs):
    process = await asyncio.create_subprocess_exec(
        "node",
        "tests/ha/snapshot.mjs",
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
    )
    try:
        configs = json.loads(await asyncio.wait_for(process.stdout.readline(), 10))
        await proof(root, process, *configs)
        sample = logs.getvalue()
        for event in (
            "startup",
            "cache_read",
            "auth_denied",
            "scope_mismatch",
            "stale_fault",
            "snapshot_unavailable",
            "recovery",
        ):
            assert f"event={event}" in sample
        for config in configs:
            assert config["access_key"] not in sample
        assert "Authorization" not in sample
        assert "synthetic-private-canary" not in sample
    finally:
        process.stdin.close()
        await asyncio.wait_for(process.wait(), 10)
    assert process.returncode == 0


if __name__ == "__main__":
    base = Path(".local-build")
    base.mkdir(exist_ok=True, mode=0o700)
    with TemporaryDirectory(dir=base) as directory:
        root = Path(directory)
        shutil.copytree("custom_components", root / "custom_components")
        logs = StringIO()
        logger = logging.getLogger("custom_components.harvest_pod")
        logger.setLevel(logging.DEBUG)
        logger.addHandler(logging.StreamHandler(logs))
        asyncio.run(run(root, logs))
        print(
            "PASS 2 synthetic Harv households, 14 entities, auth, scope, expiry, recovery, reload, restart, unload and clean logs"
        )
