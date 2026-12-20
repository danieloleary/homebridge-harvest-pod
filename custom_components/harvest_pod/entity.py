"""Shared identity and availability for synthetic Harv readings."""

from datetime import UTC, datetime

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import DOMAIN, NAME


class HarvEntity(CoordinatorEntity):
    _attr_has_entity_name = True

    def __init__(self, coordinator, group, field, name):
        super().__init__(coordinator)
        self.field = f"{group}_{field}"
        identity = coordinator.identity
        self._attr_unique_id = f"{identity}_{self.field}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, identity)}, name=NAME)
        self._attr_name = name

    @property
    def reading(self):
        return self.coordinator.data["values"][self.field]

    @property
    def available(self):
        return super().available and self.valid

    @property
    def extra_state_attributes(self):
        data = self.coordinator.data
        return {
            "synthetic": True,
            "source": data["source"],
            "observed_at": datetime.fromtimestamp(
                data["observedAtMs"] / 1000, UTC
            ).isoformat(),
        }
