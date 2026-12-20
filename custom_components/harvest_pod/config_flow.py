"""Confirm a synthetic Harv scope using a dedicated read credential."""

import logging

import voluptuous as vol
from homeassistant.config_entries import ConfigFlow
from homeassistant.helpers.selector import (
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from . import DOMAIN, NAME
from .cache import SnapshotError, binding, read_snapshot

_LOGGER = logging.getLogger(__name__)


class HarvFlow(ConfigFlow, domain=DOMAIN):
    """Require a verified snapshot before creating a scoped device entry."""

    VERSION = 2

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            try:
                frame = await read_snapshot(
                    user_input["port"], user_input["access_key"]
                )
            except SnapshotError as error:
                _LOGGER.warning("event=%s synthetic=true", error)
                errors["base"] = str(error)
            else:
                await self.async_set_unique_id(binding(frame))
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=NAME,
                    data={
                        "port": user_input["port"],
                        "access_key": user_input["access_key"],
                    },
                )
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required("port"): vol.All(
                        vol.Coerce(int), vol.Range(min=1024, max=65535)
                    ),
                    vol.Required("access_key"): TextSelector(
                        TextSelectorConfig(type=TextSelectorType.PASSWORD)
                    ),
                }
            ),
            errors=errors,
        )
