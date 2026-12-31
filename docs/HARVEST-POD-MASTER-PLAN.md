---
title: "Harvest Pod for Homebridge master plan | Harv"
description: "Read the v2 product plan for the read-only Harvest Pod integration, local agent interface and proposed Home Palantir dashboard."
---

# Harvest Pod for Homebridge: Master Plan, 10x Edition

**By O'Leary Good, LLC.** v2, December 14, 2026. The plan covers the Homebridge integration, the local agent interface, and the proposed Home Palantir dashboard.

This plan describes goals. See the [verification checklist](HOMEBRIDGE-VERIFICATION.md) for evidence by release and client.

## 0. The three expansions

1. **Documentation as product.** Harvest's official docs, manuals, and the Pod's own Home App routes become a public, machine-readable knowledge base that no one else has built.
2. **Climate as a feature.** The integration understands where the house sits, what its utility charges by the hour, and how its thermal battery performs across seasons. Use measured readings to show how performance changes.
3. **Builders as the distribution channel.** Owners now build their own apps with Lovable, Claude, and Codex. We ship the surfaces those builders and their agents consume: an OpenAPI spec, an MCP server, LLM-readable docs, and one-shot starter prompts. Every app an owner builds on our layer is distribution we did not have to buy.

The end state those builders want is **a Palantir for the smart home.** One fusion board where the thermal battery, the rooms, the water, the weather, and the people resolve into a single honest picture. Section 7 is that product. The Harvest integration is how we earn the right to build it.

## 1. The product family

- **homebridge-harvest-pod** (the wedge): HomeKit integration, dual transport, read-only v1.
- Harv’s Homebridge child bridge hosts local MCP tools for charge, flow and history. The vendor energy report remains unavailable. Home Assistant uses a separate HomeKit Device bridge. The native component remains a synthetic sandbox.
- **The Census** (the knowledge asset): API-CENSUS.md plus an OpenAPI 3 spec of the Pod's local API, graded by evidence tier, versioned against Pod firmware.
- **Home Palantir by O'Leary Good** (the flagship): the fusion dashboard, Section 7. The plan calls for an open core and a Lovable reference app owners can rebuild for their own installations.
- **Sibling modules** (the ecosystem): QuietCool (Jan 2027), INKBIRD, ecobee analytics, water (EBMUD first), utility usage (PG&E first). Each inherits the brand, the freshness contract, and the maintenance system.

## 2. What an insider knows (carried from v1, still load-bearing)

- The Harvest Pod manages the thermal battery. In a Classic SANCO2 system, the heat pump stores cheap energy overnight as heat in the tank. The air handler uses that heat to warm the house. The same tank supplies hot water. Charge percentage is the headline number.
- The Home App is the API. No public cloud API exists. Local-first is not a preference, it is the only route.
- Use read-only routes on the trusted local subnet. Firmware 2.5.24 adds a login challenge. Use a dedicated app password for reads and keep installer credentials in the console.
- A Pod may be reachable only from its own subnet. The native API and a read-only logger database support both direct and segmented installations.
- Firmware can update automatically. Check for version and route changes during maintenance.
- Night Cooling is the ecobee's ventilator, not a Pod feature. Knowing where the system boundary is, is the credibility.

## 3. Measurement guides

Show owners how to join meter intervals, thermostat runtime, and Pod observations. Use synthetic worked examples in public documentation.

- Estimate load-shifting value from actual draw times and the owner's rate plan.
- Compare morning indoor temperature to the target across outdoor temperature bands. A per-home **Recovery Grade** belongs in the dashboard and seasonal playbooks.
- Evening coast is measurable in indoor temperature change and heating duty during the peak window. **Coast Grade** joins Recovery Grade on the scorecard.
- Free cooling supplied a measurable share of cooling device-hours. **Free Cooling Share** is the third scorecard metric.
- Compare humidity sensors and flag persistent disagreement in the dashboard.
- Gas after full electrification can show whether a cooking-only load remains.
- Water belongs on the same board as heat because leaks and irrigation are thermal-system-adjacent risks. A hot-water leak is both.

These generalize into **the O'Leary Good Scorecard**: Recovery, Coast, Free Cooling Share, Humidity Truth, Tank Discipline (charge at wake-up vs schedule), and Cost Truth (priced at actual draw times). Every module we ship reports into the scorecard's definitions. One definition of every status, computed once, consumed everywhere.

## 4. Climate intelligence layer

The local climate affects how much heat a house needs. The rate plan affects when it costs less to charge the thermal battery. The platform models both.

- **Site profile** (the dossier method, productized): elevation from USGS DEM, facade orientation from parcel geometry, terrain horizon from DEM, canopy fraction from aerial imagery, solar windows by month. Compare measured room and outdoor behavior against the local terrain, exposure, and canopy.
- **Rate plan library:** PG&E EV2-A first (peak 16:00-21:00, part-peak shoulders, ~22c spread), then the other California IOUs and TOU plans Harvest owners actually sit on, then national. The Pod already optimizes against these; the platform makes the optimization *legible*: tonight's charge plan, tomorrow's expected coast, priced at draw times.
- **Seasonal playbooks**, shipped as docs and encoded as Palantir prompts: the spring free-cooling tune, the fall recovery check, the summer irrigation audit, and the pre-trip away watch (hot-water flow with an empty house is a leak alarm).
- **Typical-climate baselines:** use a regional reference station and include cold-night and degree-day context with each grade.

## 5. Documentation program

- **API-CENSUS.md**: every Pod route, evidence tier (verified / documented / reported / unknown), firmware version where behavior was observed. Updated by the drift lane, versioned with the repo.
- **OpenAPI spec**: generated from the census, so Lovable, Claude, and Codex can scaffold against the Pod API without reading prose.
- **llms.txt and LLM-first docs**: the full docs in the shapes agents ingest best. If an owner's builder agent cannot understand our integration in one context load, the docs are wrong.
- Explain where to enter the local address and when to choose the logger database.
- **Owner-truth docs**: the measured-truth library (Section 3) published as plain-language guides. This is the content moat: nobody else can write "what a thermal battery actually does in February" from joined meter data, because nobody else has the data pipeline. We do, on day one.

## 6. Builder-first distribution

Assume the owner builds with Lovable, Claude, or Codex open on the desk. Ship for that desk:

- **MCP first.** The MCP server is the primary integration surface; the Homebridge plugin is one consumer of the same core.
- **Starter prompt pack:** tested prompts that generate a personal thermal dashboard in Lovable from the MCP in one shot; a Claude/Codex variant that scaffolds a logger + scorecard for a new install.
- **Fixtures and a fake Pod:** recorded response fixtures and a simulator so builders can develop without touching real hardware. This is also our CI backbone and the drift lane's comparison set.
- **Example apps gallery:** the reference Palantir (Section 7) plus two or three small builds (a tank-charge widget, a morning-recovery report) with their prompts published. Show the prompt, not just the app: the prompt is the reproducible part.

## 7. The Home Palantir (flagship)

One board, every system, nothing pretending to be fresher than it is.

- **Fusion rule:** every tile carries its source and its data age. Stale demotes visibly. Dead renders as dead. Presence is household-level, binary, and labeled inferred when it is inferred.
- **Layers:** thermal (Pod, tank, scorecard), rooms (ecobee sensors per room against setpoints), air (multi-voice humidity, CO2, attic once QuietCool pairs), water (EBMUD actuals, Pod hot-water leak signal), weather and microclimate (site profile, PWS, reference station), energy (PG&E intervals priced by TOU window), household (presence, away watch state).
- **The map is the interface:** tiles live on the home's own floor plan and site map.
- **Read-only v1.** Acting stays in native apps and behind the owner's word. The Palantir's job is to see clearly, which is the job every one of these systems currently fails at separately.
- **Proposed build route:** A Home Assistant or Homebridge-fed state layer, a Lovable reference app and prompts owners can use to rebuild the dashboard.

## 8. Release train and maintenance system

- v0.1: logger-mode Homebridge plugin.
- v0.5: native API transport, census v1, OpenAPI spec, fake Pod + fixtures.
- v1.0 public: GitHub under O'Leary Good, MIT, CI green, Homebridge verified-plugin standards, npm publish on the owner's separate approval, launch post built from the measured-truth library.
- Repo docs are deliverables (Owner, Dec 14, 2026): AGENTS.md (the constitution for Codex and any agent: design authority, service identity rules, freshness contract, status words, gates), CLAUDE.md (the same, Claude-facing, with the gate protocol), and a README built to the design language (vessel hero, final names with service mapping, auth onboarding, segmented-network mode). A release missing them is not a release.
- Onboarding is QR-first (Owner, Dec 14, 2026): the pairing section leads with scanning the child bridge QR; the numeric code is the fallback. Nobody types digits if a camera can read them.
- Compatibility is checked, not assumed: the child bridge is tested into Home Assistant via HomeKit Device, with a requirement to verify all six accessories there, results documented in the README. Homebridge is the supported route for HA users unless the check proves otherwise.
- Harv supports HomeKit through a Homebridge child bridge using HAP. Harv 2.3.6 also includes an optional Matter bridge for five readings. Its humidity sensor displays tank charge as a percentage. Matter pairing needs separate client verification.
- Matter compatibility is a stated goal (Owner, Dec 14, 2026): near-term via Home Assistant's Matter bridge (requires end-to-end testing), Homebridge's own Matter support watched by the maintenance lane, native Matter via matter.js as the v2 goal. The README says what works today versus what is a goal, in those words.
- The owner's own use cases are the acceptance tests (Owner, Dec 14, 2026): away-watch leak signal, morning recovery grading, evening coast visibility, warm evenings as a deliberate priced choice, one-glance tank state. Agent integration is a headline feature: the MCP markets on the README's first screen, and success means an owner's agent answers "tank state, heat pump running, hot water events while we were away" without the owner opening an app.
- Child bridge test suite is a release gate: pairing, identity persistence across restarts and reinstalls (no forced re-pair), stale faulting, restart recovery.
- Logging is a feature: structured, leveled, real error text, covering startup, denied reads, polls, stale transitions, and drift. Secrets never appear in logs, and automated tests assert both the log lines and their cleanliness; a secret scan over sample logs runs in CI.
- Maintenance (Codex lanes, Muse gates): weekly drift replay against the canary, dependency and platform watch, issue triage drafts, scorecard definition stewardship. Status words exact everywhere: staged, verified, live.
- The Harvest relationship: when v1.0 ships, the publisher owns any partnership outreach to Harvest. The integration and measured-truth library support that conversation.

## 9. Commercial shape (options, not commitments)

- Core stays open source; that is the distribution.
- Paid surfaces when owners ask, not before: hosted logger and history sync, the Palantir as a managed build, site-profile generation as a service for installers.
- Installer channel: Air Synergy-class installers hand owners a QR code at install; the plugin is the post-install experience Harvest never gave them. That channel is the business, if there is one.

## 10. Risks

- Harvest ships their own or changes the API: census + logger transport keep working; the scorecard and Palantir layers are ours regardless of whose plugin feeds them.
- Support burden: the docs program and the fake Pod exist to absorb it; anything else routes to issues, triaged by the lane.
- Scope creep into control: refused by design until the safety review exists. Seeing clearly is the product.

## 11. Promo plan: where Homebridge people with Harvest systems actually gather

The audience is small, technical, and findable. Channels, in launch order:

- **Homebridge Discord** (the daily hangout): soft launch in the plugin and showcase channels, recruit 5-10 Harvest owners as beta testers, live in the thread while they install. This room decides whether the plugin is real.
- **The verified plugin listing** (the permanent storefront): once v1.0 is stable, the badge plus search placement inside Homebridge does quiet distribution forever.
- **r/homebridge and r/HomeKit**: the launch story, told as the vessel and the Siri answer, not as a feature list. One good post each, then be present in comments for a week.
- **r/heatpumps and the electrification crowd** (Discords, Facebook owner groups, TECH Clean California circles): Harvest owners skew electrification-first; the measured-truth content ("what a thermal battery actually does in February," from joined meter data nobody else has) is written for this room.
- **Harvest's own owner channels**: owner groups and Harvest's community surfaces, approached as a gift, not a pitch; the partnerships send to Harvest itself (Section 8) warms this.
- **The installer channel**: Air Synergy-class installers hand owners a QR at install; the plugin becomes the post-install experience. One installer partner is worth a hundred posts.
- **Publisher channels**: the publisher's social channels and the O'Leary Good site, with the Lovable-built Palantir as the demo link. The launch asset everywhere is the vessel filling, the Siri clip, and an evidence-backed example.

Rule for all of it: show the thing working in a real house, answer every technical question in the open, and never claim a savings number the data does not support. The credibility is the campaign.

*Plan owner: Muse, for O'Leary Good, LLC. Companion docs: API census (Phase 2), HARVEST-POD-MCP-CATALOG.md, HARVEST-POD-DESIGN.md, TOPOGRAPHY-SOLAR.md, HARVEST-DEEP-ANALYSIS.md, EBMUD-WATER-ANALYSIS.md, HUMIDITY-ANALYSIS.md.*
