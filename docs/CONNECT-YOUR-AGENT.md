# Connect your agent to Harv

**Which surface am I?** Dots, duets, Muses, and friends all get the same Harv brain and the same answers. Pick the app where you already talk.

In Homebridge → Harvest Pod → **Local app, agents, and Siri**, turn on **Enable local access**, choose **Generate key**, save, and restart the child bridge. The examples use `http://127.0.0.1:8932` on the Homebridge computer. For another device on your trusted home network, set **Local service address** to the Homebridge computer’s private IPv4 address and use that exact address and your **Local service port** in every URL below.

**Local network only.** Harv reads the latest observation and leaves the Pod alone. HTTP sends the owner key and answers in clear text. Keep the listener on your trusted LAN and off the public internet. Keep the key in the client’s local environment and out of Git, chat, and logs. Use a scoped household key once that feature lands. To revoke the current shared key, generate a new one in Homebridge, save, and restart the child bridge. Update the clients you still want connected. To cut off all access, turn off **Enable local access**, save, and restart.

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

**What a good answer sounds like.** A fresh synthetic example is “My Thermal Battery is at 32 percent, about 49 gallons of hot water equivalent.” The tool gives the source, observation time in UTC, and age. Over 15 minutes old, Harv calls the reading stale and describes the last reading in the past tense. With no reading, Harv says “I can’t see a Thermal Battery reading right now.”

## Muse

**Proven Dec 17, 2026 (UTC).** Add a local MCP connection with these values. Supply the bearer value from `HARVEST_OWNER_ACCESS_KEY` in Muse’s private client environment. If your build asks for a bearer token, supply the raw key from that variable.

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

## Codex

**Proven Dec 17, 2026 (UTC).** Add this to `~/.codex/config.toml` and start Codex from the terminal where you set the key.

```toml
[mcp_servers.harvest_pod]
url = "http://127.0.0.1:8932/mcp"
bearer_token_env_var = "HARVEST_OWNER_ACCESS_KEY"
```

Ask **“How much hot water is there?”** Look for a `tank_state` call and Harv’s charge and equivalent gallons or its stale or unavailable status.

## MCP Inspector

**Proven Dec 17, 2026 (UTC).** To check **“How much hot water is there?”** without a chat client, run `tank_state` directly. Inspector should return Harv’s `sentence` and freshness fields in `structuredContent`.

```bash
npx -y @modelcontextprotocol/inspector@2.19.0 --cli "$HARVEST_URL/mcp" \
  --transport http --header "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY" \
  --method tools/call --tool-name tank_state
```

## Plain REST

For anything else that can make a local HTTP request, **“How much hot water is there?”** maps to either GET below. Use the same bearer key from your environment. Read `sentence` from the JSON. Both routes give the same wording and freshness status, and `/tank.json` also gives `tank_charge_pct` and `tank_gal`.

```bash
# Pick one. Both answer the same question.
curl -fsS --header @- "$HARVEST_URL/sentence" <<< "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY"
curl -fsS --header @- "$HARVEST_URL/tank.json" <<< "Authorization: Bearer $HARVEST_OWNER_ACCESS_KEY"
```

## ChatGPT

**Untested. Requires the remote pilot.** ChatGPT cannot use your private LAN URL. In ChatGPT’s Developer mode, add the app with the pilot’s HTTPS URL and authentication settings. Attach it to a new chat and ask **“How much hot water is there?”** Check that the app lists and calls `tank_state` and that the reply gives the charge and equivalent gallons, the last reading with its age, or an unavailable answer. Keep your local listener private.
