"""Shared identity and availability for synthetic Harv readings."""

from datetime import UTC, datetime

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import DOMAIN, ID, NAME


class HarvEntity(CoordinatorEntity):
    _attr_has_entity_name = True
    _attr_device_info = DeviceInfo(identifiers={(DOMAIN, ID)}, name=NAME)

    def __init__(self, coordinator, group, field, name):
        super().__init__(coordinator)
        self.group = group
        self.field = field
        self._attr_unique_id = f"{ID}_{group}_{field}"
        self._attr_name = name

    @property
    def reading(self):
        data = self.coordinator.data
        if self.group == "ThermalBattery" and data.get("estimatesPaused"):
            return None
        item = data.get(self.group)
        return item.get(self.field) if isinstance(item, dict) else None

    @property
    def available(self):
        return super().available and self.valid

    @property
    def extra_state_attributes(self):
        data = self.coordinator.data
        attributes = {
            "synthetic": True,
            "source": data["source"],
            "observed_at": datetime.fromtimestamp(data["time"] / 1000, UTC).isoformat(),
        }
        if data.get("thermalNotice"):
            attributes["reading_notice"] = data["thermalNotice"]
        return attributes
