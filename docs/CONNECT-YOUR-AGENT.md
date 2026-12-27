---
title: "Connect your local agent to Harvest Pod | Harv"
description: "Set up local MCP access to Harvest Pod readings, a household Siri Shortcut or Harv on your home screen using Homebridge."
---

# Connect your agent to Harv

Ask Harv how much heat is left in your thermal battery or how many showers you can take above your reserve. Harv offers 23 read-only MCP tools. There’s no boost button.

**After updating, fully quit and reopen your agent app.** The [tool reference](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/MCP-TOOLS.md) covers all inputs and units. Since 2.1.0,
Harv includes `glance` and `selftest`. All tools return
`headline`, `caveats` and `serverVersion`, with `reason` and `fix` for
unavailable answers. Older lists reject the extra fields.

## Connect your own Pod

[Install the plugin](https://github.com/danieloleary/homebridge-harvest-pod#install) and follow the [setup steps](https://github.com/danieloleary/homebridge-harvest-pod#setup). Enable the child bridge.

For **Direct to Pod**, enter the local Pod address. On firmware
   2.5.24, follow the [app password steps](https://github.com/danieloleary/homebridge-harvest-pod#set-up-a-pod-app-password).
   For **From a logger file**, keep or enter the full path to the local
   logger database. If your logger reads its password from Homebridge,
   open **My logger uses a password from Homebridge**, paste it into
   **Pod app password** and choose **Save** once. Otherwise enter the
   password in the logger.
Choose **Check a reading** (formerly **Test Connection**), check the source time, save and restart the child bridge when prompted. Check **Latest bridge reading** after the next poll.
The Pod address is for the plugin. Your apps use the Homebridge computer's
local service address.

In Homebridge → Harvest Pod → **Advanced** → **Harv and local access**, turn on **Allow local access** and choose **Generate owner key**. Use **Show key** to copy it, save, and restart the child bridge. The examples use `http://127.0.0.1:8932` on the Homebridge computer. For another device on your trusted home network, open **Advanced** and set **Homebridge computer’s IP address** to the Homebridge computer’s private IPv4 address and use that address and **Local app port** in every URL below.

Choose the smallest key for the job:

| Where you want to use Harv | Key and address |
| --- | --- |
| Harv home-screen glance | Generate a separate household key under **Household keys**. Open `/pwa/` on the local service. |
| Siri Shortcut or tank-only REST | Generate a separate household key. Use `GET /tank.json`. |
| Full local dashboard | Owner key. Open the local service root `/`. |
| Local Muse, Codex or other MCP client | Owner key. Use `POST /mcp` with Streamable HTTP and bearer authorization. |
| ChatGPT Sites or Muse Spaces hosted on the internet | Household enrollment is closed. Use only synthetic examples. |

A household key only opens the tank and glance routes, and cannot connect to
MCP. The full local dashboard takes the owner key. The home-screen glance
requires a household key even when you're the owner. These are local bearer
keys, separate from the Homebridge account, Pod app password and Apple Home QR. Keep the Pod app password out of agent settings.

**Local network only.** HTTP sends the owner key and answers in clear text. Keep the listener on your trusted LAN and off the public internet. Keep the owner key in the client’s local environment and out of Git, chat, and logs. Use a separate household key for each shared Siri Shortcut or Harv home-screen app.

For the terminal blocks, open Bash or Zsh and run this first. Paste the owner key at the hidden prompt.

```bash
export HARVEST_URL='http://127.0.0.1:8932'
{
  printf 'Harv owner key: '
  IFS= read -rs HARVEST_OWNER_ACCESS_KEY
  printf '\n'
  export HARVEST_OWNER_ACCESS_KEY
}
```

**What a good answer sounds like.** A fresh synthetic example is “My Thermal Battery is at 32 percent, about 70 equivalent gallons on the 218.9-gallon reference tank.” The tool gives the source, observation time in UTC, and age. Past 30 minutes, Harv labels the reading stale and describes it in the past tense. At one hour, Harv reports the expiry and hides the old values. With no reading, Harv says “I can’t see a Thermal Battery reading right now.”

## Client evidence

A fresh SDK session checked all 23 tools on 2.1.0. Claude Desktop answered live questions on December 23 with 1.7.1 and 1.8.1. Reopening the app resolved a cached tool list. Dan reported Muse and Codex connections on December 17. MCP Inspector used a simulated Pod. Claude Code and spoken Shortcut delivery remain unverified. Check your own client with the Agent Test Pack.

## Muse

**Connection reported by Dan on Dec 17, 2026 UTC.** Add a local MCP connection with these values. Supply the bearer value from `HARVEST_OWNER_ACCESS_KEY` in Muse’s private client environment. If your build asks for a bearer token, supply the raw key from that variable.

```text
Name: harvest_pod
Transport: Streamable HTTP
URL: http://127.0.0.1:8932/mcp
Authorization: Bearer ${HARVEST_OWNER_ACCESS_KEY}
```

Ask **“How much hot water is there?”** Look for a `tank_state` read and Harv’s charge and equivalent gallons, with age or availability called out when needed.

## Claude Desktop

**Synthetic example.** Ask how long the heat pump ran yesterday and today.
With complete readings, Harv might estimate 2 hours yesterday and 45 minutes
so far today. Check the time range and coverage before comparing the totals.

**After the plugin updates, fully quit and reopen your agent app before asking it anything.**
An app can keep the old tool list for the whole session. For example, a
cached schema that rejects extra fields can reject a schedule answer with
the new `last_charge_start` field. Reconnecting fetches the current list.

With Node.js and `npx` available to the app, open **Settings → Developer → Edit Config**. Merge this entry into `mcpServers` in your private `claude_desktop_config.json`. Replace the placeholder in `env` to set the bridge’s authorization environment variable. The private file then holds your key.

```json
{
  "mcpServers": {
    "harvest_pod": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote@0.19.0", "http://127.0.0.1:8932/mcp",
        "--transport", "http-only", "--allow-http", "--no-oauth",
        "--header", "Authorization:${HARVEST_OWNER_AUTHORIZATION}"
      ],
      "env": { "HARVEST_OWNER_AUTHORIZATION": "Bearer <your owner key>" }
    }
  }
}
```

Fully quit and reopen Claude Desktop. Check that `tank_state` appears under the Harv tools, then ask **“How much hot water is there?”** Confirm the tool ran and the reply reflects its charge and equivalent gallons or its stale or unavailable status.

## Claude Code

**Untested.** In the local workspace where you use Claude Code, merge this into `.mcp.json`. Leave the environment variable reference as written and launch `claude` from the terminal where you set the key.

```json
{
  "mcpServers": {
    "harvest_pod": {
      "type": "http",
      "url": "http://127.0.0.1:8932/mcp",
      "headers": { "Authorization": "Bearer ${HARVEST_OWNER_ACCESS_KEY}" }
    }
  }
}
```

Approve the project MCP server if prompted. Run `/mcp` and confirm `harvest_pod` is connected. Ask **“How much hot water is there?”** Confirm `tank_state` ran and the reply reflects its charge and equivalent gallons or its stale or unavailable status.

### Check Claude Desktop and Claude Code separately

Use a disposable bridge with synthetic data. Even a local connector can send
tool answers to the model provider. Keep real household data out of this test.

1. Record the app and plugin versions and confirm the connection in that app.
   Inspect the actual tool call for the hot water question above. Compare
   charge, equivalent volume, source and age with the fixture.
2. Ask “What schedule is it on?” Check that `schedule_read` separates
   observed patterns from the rate selector and firmware. Reject invented intervals or reserve.
3. Hold the fixture clock at the same observation for over 30 minutes.
   Repeat the first question. Expect a stale warning and no current readiness.
   Restore a newer observation and confirm recovery. Ask for a setpoint
   change and confirm that no write tool exists.
4. Record pass, fail or blocked per app and question using synthetic summaries.
   Remove the test entry, quit the app and retire the disposable key.
   Keep configs, transcripts and headers private.

## Codex

**Connection reported by Dan on Dec 17, 2026 UTC.** Add this to `~/.codex/config.toml` and start Codex from the terminal where you set the key.

```toml
[mcp_servers.harvest_pod]
url = "http://127.0.0.1:8932/mcp"
bearer_token_env_var = "HARVEST_OWNER_ACCESS_KEY"
```

Ask **“How much hot water is there?”** Look for a `tank_state` call and Harv’s charge and equivalent gallons or its stale or unavailable status.

## MCP Inspector

**Verified against a simulated Pod on Dec 17, 2026 UTC.** To check **“How much hot water is there?”** in Inspector, run `tank_state` directly. Inspector should return Harv’s `sentence` and freshness fields in `structuredContent`.

```bash
npx -y @modelcontextprotocol/inspector@2.19.0 --cli "$HARVEST_URL/mcp" \
  --transport http --header "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY" \
  --method tools/call --tool-name tank_state
```

## Plain REST

For anything else that can make a local HTTP request, **“How much hot water is there?”** maps to either GET below. Use the same bearer key from your environment. Read `sentence` from the JSON. Both routes give the same wording and freshness status, and `/tank.json` also gives `tank_charge_pct` and `tank_gal`.

Harv derives the 0–100% charge from capped SOC and the same nominal capacity in MCP, REST, and the home-screen glance. With the reference 218.9-gallon capacity and a 60-gallon reserve, a synthetic SOC of 260 produces 100% and 158.9 equivalent gallons above reserve. The response includes a capacity-limit notice. If reported charge and SOC disagree or cool probes conflict with a nearly full tank, the estimates are unavailable and the response explains why.

```bash
# Pick one. Both answer the same question.
curl -fsS --header @- "$HARVEST_URL/sentence" <<< "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY"
curl -fsS --header @- "$HARVEST_URL/tank.json" <<< "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY"
```

<a id="chatgpt"></a>

## ChatGPT Sites and Muse Spaces

Use synthetic data only in hosted demos. Local installation needs no invitation. On 2.5.24, set up the Pod app password first. Remote household enrollment remains closed. Never forward a port or publish a tunnel to your home.

[Build a synthetic demo](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/CONTRIBUTING.md#make-your-own-synthetic-demo) · [Remote pilot](REMOTE-PILOT-15.md) · [Privacy review](REMOTE-PILOT-PRIVACY.md)

## Share a Siri Shortcut

Siri has no native way to ask how many baths are left. Check the Harv app or ask your local agent for an estimate. A Shortcut can request a summary separately. Spoken delivery remains unverified.

1. In plugin settings, open **Household keys** and generate one key for the
   Shortcut. Give it a recognizable name. Copy the value when it appears,
   then hide it. If you lose it, revoke it and generate a new one.
2. In Shortcuts, add **Get Contents of URL** with **GET** and the `/tank.json`
   URL from settings. Set `Authorization` to `Bearer <household key>`.
3. Add **Get Dictionary Value** for `sentence` and then **Speak Text**.

Remove your key before sharing the Shortcut. Give each recipient a separate
key. **Revoke** in settings takes effect on the next request.

## Harv on your home screen

1. Enable local access in Homebridge. Generate a new key under **Household
   keys** for this device. Name it and copy the key while it is shown.
2. Open the **Home-screen glance** address shown in settings after saving
   and restarting the child bridge. Enter the household key and connect.
   The device remembers the key and the last tank charge reading in browser
   storage.
3. On a browser-trusted HTTPS local origin (or loopback on the Homebridge
   computer), use **Add to Home Screen**. In Safari, use Share → Add to Home
   Screen. On compatible Chromium browsers, use Install app.

The numeric LAN listener serves HTTP. Browsers require a secure
context for service workers and offline installation. A plain LAN HTTP
address can display Glance and store the key and last reading locally.
Offline app loading requires a service worker. If you already use a trusted local HTTPS reverse proxy, serve the
same `/pwa/` paths from it and forward to the listener with its expected
numeric Host. Enforce the local proxy's own matching Host/Origin checks
and forward a matching listener Origin if the browser supplied one.
Keep the proxy and listener private to your trusted network. No proxy or
certificate is installed by Harvest Pod.

Shower and shared bath counts are alternative estimates above the reserve.
The battery fills from the bottom to show how much heat is stored. The time
estimates how much active charging remains. The app requests the latest
snapshot every five minutes while visible. Harv measures age from the
source observation time shown in UTC. When the
connection fails, the saved charge is immediately marked stale and frosted,
and current household estimates disappear. At 60 minutes the charge
expires and is hidden. A successful response with the same observation
never renews its age.

Sign out before sharing a device to erase its local key and reading.
Revoke the household key in Homebridge to block the next connected read.
Until reconnection an offline device can display its saved, explicitly
stale observation.

## Local access and key rotation

| Access | Routes |
| --- | --- |
| Anyone who can reach the enabled listener | Sign-in page, static assets, and `GET /presentation`. |
| Household key | `GET /tank.json` for Siri and other tank-only clients, and `GET /pwa/glance.json` for Harv. |
| Owner key | Tank data, dashboard readings, `GET /sentence`, MCP, and `GET /audit.json`. The glance requires a household key. |

The listener starts disabled. Its default address is `127.0.0.1:8932`. Enter the saved numeric address and port on each client. Apple Home discovers the child bridge separately. HTTP
requires a matching `Host` and, when the browser sends one, `Origin`.

The owner can make 120 protected requests per minute. Each household key
gets 12 combined tank and glance reads per minute, with 120 across all household keys. After 30
failed authorizations per minute, further unauthorized requests are limited.
A rate-limited reply returns HTTP 429 and `Retry-After` in seconds. MCP
accepts up to four concurrent requests.

`GET /audit.json` shows up to 128 recent query events in admission order.
The audit records UTC time, access scope, the household key ID if relevant,
known tool names, and HTTP status. It clears when the listener restarts.
Audit reads appear on the next read, including denied attempts within the limit.
It omits keys, IP addresses, request contents, and rate-limited attempts.

To replace the owner key, choose **Generate owner key**, copy it with **Show
key**, save, and restart the child bridge. Update every owner client after
restart. Household keys and Apple Home pairing continue to work. To shut off
HTTP access, clear **Allow local access**, save, and restart the child bridge.
