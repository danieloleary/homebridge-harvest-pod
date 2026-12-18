---
title: "Pod spacing audit | Harv archive"
description: "Archived Harvest Pod engineering report covering “Pod spacing audit”."
---

# Pod spacing audit

Branch `pod-spacing-14` starts at `origin/main` commit `f080cdb` (v1.3.0).
Verified with synthetic fixtures on Linux x64, Node v24.22.3. No live
installation, pairing store or published package was changed.

## Findings

The scheduler waited after each poll. Test Connection used a separate
in-memory timer. Each could issue four GETs, even together, and restarting
cleared both timers. A schedule question could add another GET outside
the poll. The old per-process promise only deduplicated that last question.

I treated 300 seconds as the minimum between cycles. The bridge and preview
now share a single SQLite row in private Homebridge storage. A short
transaction claims the cycle and clears any old success before network I/O.
Each GET checks ownership and extends the deadline to at least 300 seconds
from dispatch. Inside the cycle a one-second pause follows each completed
attempt before the next GET. No database lock spans that pause or the network.
The scheduler still backs off on failure. A competing reader can receive
busy, so the bridge may wait through backoff if the preview wins.

The row holds a source digest, cycle identifier, UTC epoch deadline, demand
flag and at most one normalized reading with endpoint metadata and optional
rate information. Only a matching origin may reuse fresh data. Reuse keeps
source time, including the inclusive 15-minute boundary. Missing or unsafe
spacing storage prevents reads. A separate history failure still permits
coordinated telemetry. Standalone transports without Homebridge storage
are outside this coordination scope.

A schedule question can mark the next cycle for one additional read. The
first answer can be unavailable. Questions never initiate a separate Pod
request on the installed paths. No write route or login was added. The
logger, accessory definitions, pairing configuration and MCP names are
unchanged.

## Evidence

- `npm run test:coverage` passed 146 of 146 tests with 97.70% line and
  96.51% branch coverage. The disposable child paired, retained IDs through
  restart and reinstall, faulted stale data and recovered.
- `test/pod-spacing.test.mjs` synchronized two Node processes against one
  loopback fake Pod. One won and one reported busy. The server saw four
  GETs. A new process at 299,999 ms reused the original timestamp. An
  alternate address could not borrow it. At 300,000 ms the next cycle
  made five GETs including one rate lookup. The shortest measured
  within-cycle arrival gap was 1,003 ms, rounded down. The five-minute
  boundary used an injected UTC clock, not a wall-time soak.
- A 503 consumed its slot, and killing the reader after its first GET
  left the slot reserved. Restart at 299,999 ms added zero requests in
  both cases. Recovery with a duplicate at 900 seconds preserved its age.
  One millisecond later a preview could no longer reuse it.
- `node test/privacy.mjs` passed with the platform, settings child, HTTP
  and MCP client. Only four GETs reached the fake Pod. The client listed
  15 tools. The scheduler timer advanced independently of the shared clock.
- `npm run pack:local` and `node test/packed-install.mjs .local-build/consumer`
  passed. The offline npm cache lacked dependency metadata, so the tarball
  was unpacked locally and tested with locked workspace dependencies.
- Gitleaks 8.30.1 found no matches in base history, fixture logs or
  extracted package text. The staged diff is scanned again before push.

## Open questions

- Is one second the preferred pause within a cycle? It is a conservative
  implementation choice. Device-specific limits remain unverified.
- Is a deferred rate answer acceptable on first use? It avoids background
  rate queries for owners who never ask.
- Do any installations use multiple independent storage roots for one Pod?
  They cannot share this clock. Conversely, distinct Pods under one root
  share the same budget. The deadline assumes a stable host wall clock.
  A forward clock jump or deleting storage can shorten the wait.

For rollback, restore the base plugin without touching child bridge or
accessory persistence. The base ignores the spacing database and loses
cross-process protection. Live changes and publication remain separate.
