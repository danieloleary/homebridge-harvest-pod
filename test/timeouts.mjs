// Wall-clock budgets for tests that wait on real time: network deadlines,
// spawned bridges, HAP pairing. Shared CI runners, especially the macOS Intel
// pool, can run several times slower than a local machine, and a budget that
// is generous locally becomes a coin flip there. On CI the budgets scale so
// a slow runner fails nothing by itself. Assertions never change, only
// patience. (Dec 24, 2026: the 2.0 PR and main runs each lost a different
// one of these tests to a starved runner.)
export const testTimeout = (ms) => (process.env.CI ? ms * 3 : ms)
