"""Read-only measurements and a fixture-only cumulative energy counter."""

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, UnitOfEnergy, UnitOfPower, UnitOfTemperature

from .entity import HarvEntity


async def async_setup_entry(hass, entry, async_add_entities):
    c = entry.runtime_data
    async_add_entities(
        [
            Measurement(
                c,
                "ThermalBattery",
                "percent",
                "Thermal Battery",
                SensorDeviceClass.BATTERY,
                PERCENTAGE,
                0,
                100,
            ),
            Measurement(
                c,
                "TankTemp",
                "fahrenheit",
                "Tank Temp",
                SensorDeviceClass.TEMPERATURE,
                UnitOfTemperature.FAHRENHEIT,
                -40,
                250,
            ),
            Measurement(
                c,
                "HotWaterTemp",
                "fahrenheit",
                "Hot Water Temp",
                SensorDeviceClass.TEMPERATURE,
                UnitOfTemperature.FAHRENHEIT,
                -40,
                250,
            ),
            Measurement(
                c,
                "HeatPump",
                "watts",
                "Heat Pump Power",
                SensorDeviceClass.POWER,
                UnitOfPower.WATT,
                0,
                30000,
            ),
            Measurement(
                c,
                "meter",
                "kwh",
                "Synthetic Heat Pump Energy",
                SensorDeviceClass.ENERGY,
                UnitOfEnergy.KILO_WATT_HOUR,
                0,
                1e12,
                SensorStateClass.TOTAL_INCREASING,
            ),
        ]
    )


class Measurement(HarvEntity, SensorEntity):
    def __init__(
        self,
        coordinator,
        group,
        field,
        name,
        kind,
        unit,
        low,
        high,
        state_class=SensorStateClass.MEASUREMENT,
    ):
        super().__init__(coordinator, group, field, name)
        self._attr_device_class = kind
        self._attr_native_unit_of_measurement = unit
        self._attr_state_class = state_class
        self.bounds = low, high

    @property
    def valid(self):
        value = self.reading
        return type(value) in (float, int) and self.bounds[0] <= value <= self.bounds[1]

    @property
    def native_value(self):
        return self.reading if self.valid else None
