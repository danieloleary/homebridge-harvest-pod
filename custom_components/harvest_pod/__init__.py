"""Harv sandbox. Read only the synthetic projection of podState.read()."""

import json
import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from time import time

from homeassistant.const import Platform
from homeassistant.core import callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

DOMAIN = "harvest_pod"
NAME = "Harv (synthetic sandbox)"
ID = "harv-synthetic"
PLATFORMS = [Platform.SENSOR, Platform.BINARY_SENSOR]
_LOGGER = logging.getLogger(__name__)


def read_cache(path):
    """Fail closed on missing coverage, schema drift and unmarked input."""
    try:
        frame = json.loads(Path(path).read_text(encoding="utf8"))
        meta = frame["meta"]
        obs = frame["observation"]
        if (
            frame["synthetic"] is not True
            or type(frame["schemaVersion"]) is not int
            or frame["schemaVersion"] != 1
            or frame["installationId"] != ID
            or meta["status"] != "fresh"
            or meta["source"] not in ("native", "logger-db")
            or obs["source"] != meta["source"]
            or type(obs["time"]) is not int
            or not -15000 <= time() * 1000 - obs["time"] <= 900000
            or meta["observedAt"] != datetime.fromtimestamp(
                obs["time"] / 1000, UTC
            ).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        ):
            raise ValueError
        return {**obs, "meter": {"kwh": frame.get("syntheticKwh")}}
    except (OSError, KeyError, TypeError, ValueError):
        raise UpdateFailed("event=cache_unavailable synthetic=true") from None


class HarvCoordinator(DataUpdateCoordinator):
    """Expire the observation even between scheduled cache reads."""

    cancel_expiry = None

    def __init__(self, hass):
        super().__init__(
            hass, _LOGGER, name=DOMAIN, update_interval=timedelta(seconds=300)
        )

    async def _async_update_data(self):
        data = await self.hass.async_add_executor_job(
            read_cache, self.hass.config.path("harv-synthetic.json")
        )
        self.cancel_timer()
        delay = data["time"] / 1000 + 900.001 - time()
        self.cancel_expiry = async_call_later(self.hass, max(0, delay), self.expire)
        if not self.last_update_success:
            _LOGGER.info("event=recovery synthetic=true")
        _LOGGER.debug("event=cache_read synthetic=true")
        return data

    @callback
    def expire(self, _now):
        self.cancel_expiry = None
        _LOGGER.warning("event=stale_fault synthetic=true")
        self.async_set_update_error(UpdateFailed("Synthetic observation expired"))

    @callback
    def cancel_timer(self):
        if self.cancel_expiry:
            self.cancel_expiry()
            self.cancel_expiry = None


async def async_setup_entry(hass, entry):
    _LOGGER.info("event=startup synthetic=true")
    coordinator = HarvCoordinator(hass)
    entry.async_on_unload(coordinator.cancel_timer)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
