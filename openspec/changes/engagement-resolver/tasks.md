## 1. Contract (7.1)

- [x] 1.1 Request/response types for `mages.engagement/1` in `packages/scenario/src/engagement-contract.ts`
- [x] 1.2 Strict validator: unknown fields, required fields, types, ranges, the 64-hex seed, the id pattern, a paradigm inside its own side's laws; one error with a JSONPath, in a fixed order
- [x] 1.3 Integers checked against their source text, so `12.0` and `4e1` are refused
- [x] 1.4 Canonical JSON (sorted keys, no whitespace, safe integers only), `inputHash`, `outcomeHash`, seed derivation
- [x] 1.5 Tests: every 400 path, float refusal, ordering, canonical form, hashes (`engagement-contract.test.ts`)

## 2. Builder and resolver (7.1)

- [x] 2.1 Translate a request: laws → cells, kinds (exact then `prefix:*`), species with the declared default, foreign magic under `forbidden`; 422 for what the translation cannot carry
- [x] 2.2 Build two empty reference universes; laws as dispensation edicts over zeroed axes; mages with their paradigm's nodes; a source handle per detachment force
- [x] 2.3 Open the portal with a derived seed, `deployRaid`, spawn detachments with translated hit points and damage, `runRaid`
- [x] 2.4 Map `RaidOutcome` to victor, reason, ticks, per-force casualties, objectives, untranslated
- [x] 2.5 Tests: determinism (repeat, fresh environment, key order), the seed matters, host-laws arbitration measured by `maskedByHost` and magic damage, lopsided forces, strength alone, casualty bounds, untranslated notes, every 422 (`engagement-resolver.test.ts`)

## 3. Translation `mvee-to-mages/1` (7.2)

- [x] 3.1 Schema `packages/content/schema/translation/translation.schema.json`
- [x] 3.2 `loadTranslation` / `validateTranslation`: schema, then cells and species against the registry, id against file name
- [x] 3.3 `data/translation/mvee-to-mages-1.json`: 37 paradigms, species with a default, `mage` / `soldier` / `warship:*`, `foreignMagic: forbidden`
- [x] 3.4 Tests: loads, covers every MVEE paradigm, every refusal has a positive control (`translation.test.ts`)

## 4. Service

- [x] 4.1 `@mm/resolver`: `POST /v1/engagements`, `GET /v1/health`, `GET /v1/source`; 413 over 64 KiB, chunked or not; 400 for bad UTF-8; 500 only for a thrown fault
- [x] 4.2 `bin/serve.mjs`, `PORT` from the environment
- [x] 4.3 Workspace wiring: lock file, root `tsconfig.json`, vitest alias, `Dockerfile`, dependency-graph table and leaf test, `contracts.md` §5 deviation
- [x] 4.4 Tests: every status code, the cap at and over the limit, and two freshly spawned processes answering byte-identically (`packages/resolver/test/unit/http.test.ts`)

## 5. Gate

- [x] 5.1 `npm run verify` passes in the worktree; no golden fixture regenerated, no balance gate run
