## Why

MVEE has battles and no deterministic way to resolve them; Mages has `rules-raid`, a complete,
deterministic battle engine that arbitrates every cast against the host universe's laws. The
multiverse ledger (its design,
§10, §15.3, §20) wants a battle's outcome recorded as a `verified` fact, which is only possible if
the outcome is a pure function of what was asked: anyone can replay it.

Step 7 of the ledger plan therefore fights MVEE's magic-bearing engagements with `rules-raid`. The
wire contract, `mages.engagement/1` (written 2026-12-09), is restated in this change's
`specs/engagement-resolver/spec.md`. This change is the Mages side of it: 7.1 (the contract
and the builder that turns a request into a raid) and 7.2 (the translation `mvee-to-mages/1`), plus
the service that serves them.

Nothing in the repository today takes a battle described from outside. `raids.ts` builds a raid from
two `SimState`s it already holds, and `rival-universe.ts` builds the second one from a seed. A
caller in another game has neither: it has unit counts, per-unit strengths, its own paradigm ids
and its own species.

## What Changes

- **`scenario` gains the contract** (`engagement-contract.ts`): request and response types, a
  strict validator (400 for malformed / out of range / unknown field, with a JSONPath; integers
  checked against their source text so `12.0` is refused), canonical JSON identical in output to
  the multiverse ledger's `canonical()`, SHA-256 `inputHash` and `outcomeHash`, and seed
  derivation by SHA-256 from the request's 32-byte seed.
- **`scenario` gains the resolver** (`engagement.ts`): applies the translation (422 for anything
  it cannot carry), builds two participant worlds with `buildReferenceState` (empty), writes each
  side's laws as dispensation edicts over zeroed axes, creates real mages holding their paradigm's
  nodes, opens the portal with a seed derived from the request, deploys through `deployRaid`, adds
  detachments whose hit points and damage are the translated strength, runs `runRaid`, and maps the
  `RaidOutcome` to the response. Same request bytes, same response bytes.
- **`content` gains a translation kind** (`translation.ts`, `schema/translation/`,
  `data/translation/mvee-to-mages-1.json`): a schema plus load-time cross-reference validation
  against the registry. Outside `contentRevision`, like the audio set.
- **A new leaf package `@mm/resolver`**: `POST /v1/engagements`, `GET /v1/health`,
  `GET /v1/source` (the AGPL §13 offer) over Node's own `http`; 64 KiB cap → 413; 5xx only for an
  internal fault. `PORT` from the environment. Recorded as the fifth deviation from
  `contracts.md` §5.

## Impact

- **No rules-path code changes.** `sim-core`, `state`, `rules-*`, `coordination` and `primitives`
  are untouched, so no golden fixture and no balance baseline moves. `contentRevision` does not
  move: the translation is outside it.
- New workspace package: `package-lock.json`, root `tsconfig.json`, `vitest.config.ts` alias,
  `Dockerfile` manifest copy, and the dependency-graph table in
  `packages/sim-core/test/unit/module-boundaries.test.ts`.
- `docs/design/contracts.md` §5: the diagram gains `resolver`, and its deviation is recorded.
- Consumers: MVEE's `combat-mages-engagement-resolver` change is the first caller.
