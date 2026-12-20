"""Harv synthetic sandbox. Read the shared Harv snapshot only."""

import logging
from datetime import timedelta
from time import time

from homeassistant.const import Platform
from homeassistant.core import callback
from homeassistant.exceptions import ConfigEntryError
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .cache import FRESHNESS_MS, SCOPE, SnapshotError, read_snapshot

DOMAIN = "harvest_pod"
NAME = "Harv (synthetic sandbox)"
PLATFORMS = [Platform.SENSOR, Platform.BINARY_SENSOR]
_LOGGER = logging.getLogger(__name__)


class HarvCoordinator(DataUpdateCoordinator):
    """Expire the source observation even between cache reads."""

    def __init__(self, hass, entry):
        super().__init__(
            hass, _LOGGER, name=DOMAIN, update_interval=timedelta(seconds=300)
        )
        self.port = entry.data.get("port")
        self.key = entry.data.get("access_key")
        self.identity = entry.unique_id
        self.cancel_expiry = None

    async def _async_update_data(self):
        try:
            data = await read_snapshot(self.port, self.key, self.identity)
        except SnapshotError as error:
            self.cancel_timer()
            _LOGGER.warning("event=%s synthetic=true", error)
            raise UpdateFailed("Synthetic snapshot unavailable") from None
        self.cancel_timer()
        self.schedule_expiry(data["observedAtMs"])
        if not self.last_update_success:
            _LOGGER.info("event=recovery synthetic=true")
        _LOGGER.debug("event=cache_read synthetic=true")
        return data

    @callback
    def schedule_expiry(self, observed):
        delay = (observed + FRESHNESS_MS + 1) / 1000 - time()
        self.cancel_expiry = async_call_later(self.hass, max(0, delay), self.expire)

    @callback
    def expire(self, _now):
        self.cancel_expiry = None
        observed = self.data["observedAtMs"]
        if time() * 1000 - observed <= FRESHNESS_MS:
            self.schedule_expiry(observed)
            return
        _LOGGER.warning("event=stale_fault synthetic=true")
        self.async_set_update_error(UpdateFailed("Synthetic observation expired"))

    @callback
    def cancel_timer(self):
        if self.cancel_expiry:
            self.cancel_expiry()
            self.cancel_expiry = None


async def async_migrate_entry(hass, entry):
    """A v1 fixture has no authenticated binding to migrate."""
    _LOGGER.warning("event=legacy_fixture_requires_setup synthetic=true")
    return False


async def async_setup_entry(hass, entry):
    _LOGGER.info("event=startup synthetic=true")
    if not entry.unique_id or not SCOPE.fullmatch(entry.unique_id):
        raise ConfigEntryError("Synthetic snapshot scope is missing")
    coordinator = HarvCoordinator(hass, entry)
    entry.async_on_unload(coordinator.cancel_timer)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
