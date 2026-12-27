---
title: "Household privacy and Harvest Pod readings | Harv"
description: "Choose who can see your Thermal Battery readings in Apple Home and through local agents. Learn what a history of water draws can reveal."
---

# Your household’s privacy

Harv uses your thermal battery’s charge to estimate how much hot water is
left. A series of water draws can suggest when someone showers, wakes up
or is away. Those patterns are clues, never proof of who is home. Even
someone with only tank access can save repeated readings and learn a routine.

## Choose who can see readings

- **Apple Home only** — Leave **Allow local access** off if you don't need
  the local dashboard, Shortcuts, Harv web app or agents. Check who shares
  your Apple Home separately. Turning off the listener leaves polling,
  local history and HomeKit running.
- **An agent on the same computer** — Keep the listener on localhost.
  An owner key opens detailed readings, history tools and the query log.
  An agent may send answers to its provider or keep them in a chat.
  Check its sharing and deletion settings before connecting.
- **A Shortcut or Harv on a phone** — Give each its own household key.
  This opens tank readings and the glance, including estimates. It can't
  open the full dashboard, agent tools or query log. Use a neutral key name.

Remote enrollment is closed. Homebridge stores a saved Pod app password in plain text in `config.json` in either connection mode. For Direct to Pod, the environment override lets you leave the field blank. For **From a logger file**, use the field only if your logger reads it from Homebridge.
Keep settings and backups owner-only. On HTTP the password and session are visible on the network. The optional local listener also uses HTTP.
Someone on the network path could read or change traffic, steal a key or
replace a sign-in page. Use a trusted network, restrict access to the
devices that need it and never forward the port. Keep keys out of links,
chat, screenshots and support requests.

## Remove access and copies

1. In Homebridge settings, revoke a lost household key. This blocks the
   next read. In Harv, choose **Sign out** on each device or clear the
   site's data. The browser can remember the key and last tank reading
   even offline. Hiding an old reading doesn't erase it. Remove copies
   from Shortcuts too.
2. If the owner key was shared, generate a replacement, save and restart
   the child bridge. Update trusted clients. Close old dashboard tabs.
   To stop local HTTP entirely, turn off **Allow local access**, save
   and restart. Protect Homebridge settings and backups like passwords.
   Restoring an old backup can bring old keys back.
3. To clear Native history, stop the affected bridges first so pending
   readings finish saving. In Homebridge storage, remove the relevant
   `homebridge-harvest-pod/native-*.db` file and its matching SQLite
   sidecars. Each Pod address has its own file, including past addresses.
   The shared `homebridge-harvest-pod/spacing.db` can also hold the last
   normalized sample and polling deadline. Keep it for an active install.
   For permanent removal, include it and its sidecars in your cleanup.
   Leave Homebridge pairing and persistence files alone. Restarting Native
   starts collecting again.
4. With a separate logger, manage history on that logger. The plugin
   reads a local snapshot of the database and its active sidecars. Keep
   passwords out of the logger database and its failures table. After all bridges are stopped, leftover
   `snapshot-*` folders inside `homebridge-harvest-pod` can be removed.
   Check backups, Homebridge logs, exports, paired evidence files and
   connected apps separately. Removing the plugin alone won't erase them.

Native keeps at most 8,928 readings per address within 31 days of the
newest observation. Older rows are removed when a batch is saved.
If readings stop, the file can remain indefinitely. Household key labels,
creation times, IDs and key fingerprints stay in `harvest-pod/access.sqlite`
until revoked. The owner's recent query log holds up to 128 events in
memory and clears on listener restart.

[See key rotation, access limits and the query log](CONNECT-YOUR-AGENT.md#local-access-and-key-rotation)
