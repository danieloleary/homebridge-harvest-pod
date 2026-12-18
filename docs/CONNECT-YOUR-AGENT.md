---
title: "Connect your local agent to Harvest Pod | Harv"
description: "Set up local MCP access to Harvest Pod readings, a household Siri Shortcut or Harv on your home screen using Homebridge."
---

# Connect your agent to Harv

Ask Harv about your hot water in the app where you already talk. Harv shares the same read-only answers with every local agent.

## Connect your own Pod

[Install the plugin](https://github.com/danieloleary/homebridge-harvest-pod#install) and follow the [setup steps](https://github.com/danieloleary/homebridge-harvest-pod#setup). Enable the child bridge,
choose **Native Pod** (or **Segmented network** with an existing logger),
choose **Test Connection**, save and restart. Wait for a first fresh reading.
The Pod address is for the plugin. Your apps use the Homebridge computer's
local service address.

In Homebridge → Harvest Pod → **Local app, agents, and Siri**, turn on **Enable local access** and choose **Generate owner key**. Use **Show key** to copy it, save, and restart the child bridge. The examples use `http://127.0.0.1:8932` on the Homebridge computer. For another device on your trusted home network, set **Local service address** to the Homebridge computer’s private IPv4 address and use that address and **Local service port** in every URL below.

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
keys, separate from the Homebridge account, Pod password and Apple Home QR.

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

**What a good answer sounds like.** A fresh synthetic example is “My Thermal Battery is at 32 percent, about 49 gallons of hot water equivalent.” The tool gives the source, observation time in UTC, and age. Past 15 minutes, Harv labels the reading stale and describes it in the past tense. At one hour, Harv reports the expiry and hides the old values. With no reading, Harv says “I can’t see a Thermal Battery reading right now.”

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

**Untested.** With Node.js and `npx` available to the app, open **Settings → Developer → Edit Config**. Merge this entry into `mcpServers` in your private `claude_desktop_config.json`. Replace the placeholder in `env` to set the bridge’s authorization environment variable. The private file then holds your key.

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
2. Ask “What schedule is it on?” Check that `schedule_read` gives at most
   the rate selector and firmware. Reject invented intervals or reserve.
3. Hold the fixture clock at the same observation for over 15 minutes.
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

Harv’s gauge stays between 0% and 100% in MCP, REST, and the home-screen
glance. Equivalent gallons can keep rising after the gauge reaches 100%.
For a **synthetic example** with 260 equivalent gallons and a 60-gallon
reserve, Harv has 200 gallons to budget for 20 showers or 6 shared baths
at the default draw sizes.

```bash
# Pick one. Both answer the same question.
curl -fsS --header @- "$HARVEST_URL/sentence" <<< "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY"
curl -fsS --header @- "$HARVEST_URL/tank.json" <<< "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY"
```

<a id="chatgpt"></a>

## ChatGPT Sites and Muse Spaces

**Household enrollment is closed.** You can build a synthetic Harv demo
or use your Pod locally today. There is no household enrollment link,
remote login, hosted Harv API or hosted MCP endpoint for your Pod. A
platform account or private Site/Space sign-in controls access to that
app, and does not authorize a connection to your home.

### Make your own synthetic demo

- **ChatGPT Sites:** open the [synthetic Harv demo](https://harv.superdanno.chatgpt.site/).
  If your account offers **Remix**, create your own copy and keep its
  audience private. Otherwise, start a new private Site with the prompt
  below. The demo's remix setting is enabled, but availability to a
  stranger account, sign-in, and use of a remixed Site are unverified.
- **Muse Spaces:** a Harv Space, template link, and stranger-account
  creation or login flow have not been verified. If your Muse build supports
  creating a private Space, use the same synthetic-only prompt. For a
  local agent connection, follow [Muse](#muse) instead.

Starter prompt for either builder:

> Build a private Harv demo with a Thermal Battery glance. Label every
> view **Synthetic demo**. Use a fixed fictional reading of 32% and about
> 49 equivalent gallons. Show source as Synthetic fixture and observation
> time as example only. Let me ask “How much hot water is there?” and
> answer using that fictional reading, clearly labeled. Use the
> [Harv design language](https://github.com/danieloleary/homebridge-harvest-pod/blob/main/docs/HARVEST-POD-DESIGN.md) and keep it read-only.
> Use no network requests to a Pod, collector, relay or Homebridge. Request
> no addresses, household keys or owner keys. Keep all sample data fictional.

Use your platform's normal sign-in to open your own private demo, check the
synthetic label on the first glance, and ask the example question. This is
an illustration of the interaction. Hosted sign-in and actual tool calls
have no client evidence yet. Keep your household data out of the builder,
site code, chat, runtime secret settings and logs.

### Connect your real Pod later

The [remote pilot](REMOTE-PILOT-15.md) is a loopback-only synthetic
protocol exercise. Its proposed grants separately approve tank readings
(`tank.read`) and flow history (`flow.history`). Existing household and
owner keys are local-only, and cannot be exchanged for those grants.

Real account login and reauthentication, device enrollment and certificate
rotation, verified consent, cross-household isolation, durable revocation,
privacy and deletion operations, incident drills, and security, legal and
owner approval are still required by the [privacy and liability gate](REMOTE-PILOT-PRIVACY.md).
Keep your local listener private. Never forward a port or publish a tunnel
to connect a Site or Space. Revisit this guide after the gate opens.

## Share a Siri Shortcut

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

The brain's numeric LAN listener serves HTTP. Browsers require a secure
context for service workers and offline installation. A plain LAN HTTP
address can display the connected glance but cannot provide the offline
cache. If you already use a trusted local HTTPS reverse proxy, serve the
same `/pwa/` paths from it and forward to the listener with its expected
numeric Host. Enforce the local proxy's own matching Host/Origin checks
and forward a matching listener Origin if the browser supplied one.
Keep the proxy and listener private to your trusted network. No proxy or
certificate is installed by Harvest Pod.

Shower and shared bath counts are alternative estimates above the reserve.
The refill arc shows charge toward full; the time is an estimate of active
charging time. Each successful glance reads the brain's existing snapshot,
and the app requests it at five-minute intervals while visible. Age is
always measured from the source observation, shown in UTC. When the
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

The listener starts disabled. It uses a numeric address and port you enter
on each client. Apple Home discovers the child bridge separately. HTTP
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
HTTP access, clear **Enable local access**, save, and restart the child bridge.
