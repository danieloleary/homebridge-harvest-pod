"""One synthetic Harv device per sandbox."""

import voluptuous as vol
from homeassistant.config_entries import ConfigFlow

from . import DOMAIN, ID, NAME


class HarvFlow(ConfigFlow, domain=DOMAIN):
    """Confirm fixture use without collecting addresses or credentials."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(ID)
        self._abort_if_unique_id_configured()
        if user_input is None:
            return self.async_show_form(step_id="user", data_schema=vol.Schema({}))
        return self.async_create_entry(title=NAME, data={})
