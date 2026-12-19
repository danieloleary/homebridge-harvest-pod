"""Measured activity only. No switch or valve commands."""

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
)

from .entity import HarvEntity


async def async_setup_entry(hass, entry, async_add_entities):
    c = entry.runtime_data
    async_add_entities(
        [
            Activity(c, "WaterFlow", "active", "Water Flow"),
            Activity(c, "HeatCall", "active", "Heat Call"),
            Activity(c, "HeatPump", "running", "Heat Pump"),
        ]
    )


class Activity(HarvEntity, BinarySensorEntity):
    _attr_device_class = BinarySensorDeviceClass.RUNNING

    @property
    def valid(self):
        return type(self.reading) is bool

    @property
    def is_on(self):
        return self.reading if self.valid else None
