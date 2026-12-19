"""Run against Home Assistant Core with temporary registries and synthetic data."""

import asyncio
import json
import logging
import shutil
import subprocess
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from homeassistant import bootstrap, config_entries, loader
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry


async def proof(root, frame):
    path = root / "harv-synthetic.json"
    path.write_text(json.dumps(frame))
    hass = HomeAssistant(str(root))
    hass.config.skip_pip = True
    loader.async_setup(hass)
    hass.config_entries = config_entries.ConfigEntries(hass, {})
    await loader.async_get_custom_components(hass)
    await bootstrap.async_load_base_functionality(hass)
    await hass.config_entries.async_initialize()
    flow = hass.config_entries.flow
    result = await flow.async_init("harvest_pod", context={"source": "user"})
    assert result["type"] == "form", result
    result = await flow.async_configure(result["flow_id"], {})
    entry = result["result"]
    await hass.async_block_till_done()
    assert entry.state == config_entries.ConfigEntryState.LOADED
    duplicate = await flow.async_init("harvest_pod", context={"source": "user"})
    assert duplicate["reason"] == "already_configured"
    coordinator = entry.runtime_data
    assert coordinator.update_interval.total_seconds() == 300
    registry = entity_registry.async_get(hass)

    def identities():
        return {
            registry.async_get(key).unique_id: key
            for key in hass.states.async_entity_ids()
        }

    ids = identities()
    assert len(ids) == 8
    assert {key.split(".")[0] for key in ids.values()} == {"sensor", "binary_sensor"}

    def state(key):
        return hass.states.get(ids["harv-synthetic_" + key])

    assert state("ThermalBattery_percent").state == "32"
    assert state("HeatPump_running").state == state("HeatCall_active").state == "on"
    assert state("WaterFlow_active").state == "off"
    assert state("HeatPump_watts").state == "879"
    meter = state("meter_kwh")
    assert meter.state == "0" and meter.attributes["unit_of_measurement"] == "kWh"
    assert meter.attributes["state_class"] == "total_increasing"
    assert meter.attributes["synthetic"] and meter.attributes["source"] == "native"
    observed = meter.attributes["observed_at"]
    obs = frame["observation"]
    assert all(hass.states.get(key).state != "unavailable" for key in ids.values())

    async def refresh():
        await hass.async_add_executor_job(path.write_text, json.dumps(frame))
        await coordinator.async_refresh()

    def unavailable():
        assert all(hass.states.get(key).state == "unavailable" for key in ids.values())

    # Replaying the same sample at the boundary must not buy another five minutes.
    with patch(
        "custom_components.harvest_pod.time", return_value=(obs["time"] + 900000) / 1000
    ):
        await refresh()
        assert state("meter_kwh").attributes["observed_at"] == observed
        assert coordinator.last_update_success
        await asyncio.sleep(0.05)
        unavailable()
    with patch(
        "custom_components.harvest_pod.time", return_value=obs["time"] / 1000 + 901
    ):
        await refresh()
        unavailable()
    await hass.async_add_executor_job(path.write_text, "synthetic-private-canary")
    await coordinator.async_refresh()
    unavailable()
    frame["synthetic"] = False
    await refresh()
    unavailable()
    frame["synthetic"] = True
    frame["installationId"] = "harv-synthetic-b"
    await refresh()
    unavailable()
    frame["installationId"] = "harv-synthetic"
    frame["schemaVersion"] = 2
    await refresh()
    unavailable()
    frame["schemaVersion"] = 1
    original_observed_at = frame["meta"]["observedAt"]
    frame["meta"]["observedAt"] = "2026-01-01T00:00:00.000Z"
    await refresh()
    unavailable()
    frame["meta"]["observedAt"] = original_observed_at
    frame["meta"]["status"] = "unavailable"
    await refresh()
    unavailable()
    frame["meta"]["status"] = "fresh"
    frame["meta"]["source"] = obs["source"] = "logger-db"
    await refresh()
    assert state("ThermalBattery_percent").state == "32"
    assert state("ThermalBattery_percent").attributes["source"] == "logger-db"
    assert identities() == ids
    obs["TankTemp"] = None
    obs["HeatPump"] = {"watts": 0, "running": False}
    obs["HeatCall"]["active"] = 1
    frame.pop("syntheticKwh")
    await refresh()
    assert state("TankTemp_fahrenheit").state == "unavailable"
    assert state("HeatCall_active").state == "unavailable"
    assert state("meter_kwh").state == "unavailable"
    assert state("HeatPump_watts").state == "0"
    assert state("HeatPump_running").state == "off"
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert coordinator.cancel_expiry is None
    assert identities() == ids
    assert await hass.config_entries.async_unload(entry.entry_id)
    # HA may retain unavailable registry placeholders.
    assert entry.state == config_entries.ConfigEntryState.NOT_LOADED
    assert all(
        hass.states.get(key).state == "unavailable"
        for key in hass.states.async_entity_ids()
    )

    await hass.async_stop(force=True)


if __name__ == "__main__":
    frame = json.loads(subprocess.check_output(["node", "tests/ha/snapshot.mjs"]))
    with TemporaryDirectory() as directory:
        root = Path(directory)
        shutil.copytree("custom_components", root / "custom_components")
        logs = StringIO()
        logger = logging.getLogger("custom_components.harvest_pod")
        logger.setLevel(logging.DEBUG)
        logger.addHandler(logging.StreamHandler(logs))
        asyncio.run(proof(root, frame))
        sample = logs.getvalue()
        for event in ("startup", "cache_read", "stale_fault", "recovery"):
            assert f"event={event}" in sample
        assert "synthetic-private-canary" not in sample
        print(
            "PASS synthetic Harv flow, eight entities, expiry, recovery, reload, unload and logs"
        )
