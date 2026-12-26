# engagement-resolver — design

Contract: the `mages.engagement/1` contract (this change's `specs/engagement-resolver/spec.md`)
(`mages.engagement/1`). Where this document and that file disagree, the contract wins and this
document is wrong.

## 1. Where it lives

| piece | package | why there |
|---|---|---|
| request/response types, validator, canonical JSON, hashes | `scenario` (`engagement-contract.ts`) | the contract is about building a raid, and only `scenario` may build a world |
| translation application, world building, raid, outcome mapping | `scenario` (`engagement.ts`) | reuses `buildReferenceState`, `participantOf` and the `rules-raid` entry points `raids.ts` already drives |
| translation data, schema, load-time validation | `content` (`translation.ts`) | content is validated data; a translation is content |
| HTTP | new `@mm/resolver`, one edge to `scenario` | a socket does not belong in the composition root; recorded as `contracts.md` §5's fifth deviation, and a leaf |

## 2. Building the two participants

Each side is `buildReferenceState` with the rival's pinned options and `cohortSize`,
`foundingMages` and `foundingNodes` at zero: a universe, one academy and its library, nobody in it.
Then exactly what the request names:

- **Laws.** `permittedTechniques` and `permittedForms` are set to 0 and one `dispensation` edict is
  written per cell of every enabled paradigm. `permits()` reads dispensations before axes, so
  `captureRuleset` yields exactly the enabled set. The host's snapshot is what `openPortal` hands
  the `CastArbiter`, so arbitration is the engine's own.
- **Mages.** `createMage` rows, role `raider` (attacker) or `warden` (host), each holding every node
  of her paradigm's cells with tier ≤ `min(maxTier, 1 + floor(strength / strengthPerTier))` at
  `MASTERY_MAX`. `min(count, maxCombatantsPerSide)` are built per force; more could never be
  fielded. They deploy through `deployRaid`, so the legal-node mask, the readied list, the vigor
  charge and the masked-by-host counter are all the engine's.
- **Detachments.** `deployRaid` fields soldier cohorts at the content's single detachment size, hit
  points and damage, and a request has a strength per force, so detachments are spawned after
  `deployRaid` with `spawnCombatant` and `deploymentPosition` (an actor stream keyed on the
  combatant, so spawn order does not move any other draw). Slots left after mages are allocated one
  per force in index order, then one at a time to the force furthest below
  `ceil(count / unitsPerDetachment)`. A detachment standing for `u` units has
  `hp = clamp(u·strength·health.num / health.den, 1, maxDetachmentHealth)` and
  `damage = clamp(u·strength·damage.num / damage.den, 0, maxDetachmentDamage)`, computed in BigInt
  because the product reaches 2^53. The source handle is a bare world entity per force — no cohort
  row, so `deployRaid` cannot field it a second time.

Nothing is written back. `applyRaidOutcome` lands consequences in two live universes; these are
built for one call and discarded.

## 3. Seeds

Three `uint32`s, each the first four bytes of `SHA-256("mages.engagement/1\n<purpose>\n<seed>")`
for purposes `raid`, `host-world` and `attacker-world`. The raid draws only from its own
`RngSource` (`openPortal`). Adding a purpose later moves none of the existing three.

## 4. Mapping the outcome

| response field | from |
|---|---|
| `victor` | `attacker` if `rules-raid`'s `victorOf` gave the attacker, or no defender is standing at the end; else `host` if no attacker is on the field (killed or withdrawn); else `none` (the portal closed on both sides — the contract's own example) |
| `reason` | the `RAID_END_REASON` key name. `ceilingReached` is never answered: it is an invariant violation inside the engine, so it is a 500 |
| `ticks` | `RaidOutcome.resolutionTick` |
| `casualties[side][i].lost` | mage forces: how many of the force's mages are in `RaidOutcome.casualties`; detachment forces: the summed `count` of `cohortLosses` naming the force's handle. Stranded raiders are lost, by the engine's stranded-raider rule. Clamped to `count` (never reached) |
| `objectives` | `{ taken: status ≠ held, total }` over `RaidOutcome.objectives` |
| `untranslated` | one entry per loss of meaning, sorted by side, index, text: a paradigm not in the host's laws ("cast nothing"), an unknown species fought as the default, mages beyond the side cap, a detachment force the cap left no slot for, strength saturated at a translation limit |

`victor` departs from `victorOf` in one place: a host with nobody left standing is an attacker
victory even when the objective threshold was not reached before the portal closed. `rules-raid`
calls that a defender victory because a raid is about taking things; a battle is about the field.

## 5. The translation `mvee-to-mages/1`

Paradigms map by meaning, technique as the verb (creo makes, intellego perceives, muto changes,
perdo destroys, rego commands) and form as the object. All seventy cells are enabled since
`material-economy`, so any cell may be named. Examples: `blood` → perdo/rego/muto-corpus;
`names` → intellego/rego/muto-nomen; `threshold` → rego/creo/perdo-limen; `ferromancy` →
rego/muto/perdo-terram; `dream` → intellego-mentem, muto/creo-imaginem; `wild` → muto-vim,
creo-herbam, rego-animal, creo-ignem. Each entry carries its gloss in the data file.

Species: human, elf, dwarf, orc, gnome map to themselves; alfar → elf; dragon, draconic → draconic;
anything else is fought as `human` and reported in `untranslated`.

Kinds: `mage` (strength 10 per tier); `soldier` (25 to a detachment, health 12/1, damage 3/4, so a
full detachment at strength 10 is the engine's authored 3072 hp / 192 damage); `warship:*` (one to a
detachment, health 128/1, damage 8/1). `foreignMagic: forbidden`. Every number is untuned.

The translation is named in each response as `mages.translation:<id>@<sha256 of its canonical
JSON>`; `resolver.content` is the registry's `contentRevision`. The translation is outside
`contentRevision` so that adding or editing one moves no golden fixture.

## 6. Contract readings this change had to choose

- **`translation` in the response.** The contract's example shows `mages.translation:mvee-to-mages/1`
  and says the translation is "named by its hash in each response". This appends `@<sha256>`. A
  caller comparing the prefix up to `@` sees the example's value.
- **Mage `paradigm` missing, or present on a mundane kind.** Which kinds are magic-using is the
  translation's to say, so both are 422, not 400.
- **A paradigm outside its own side's laws** is 400: the contract states it as a property of the
  request.
- **Token lengths.** The contract bounds `engagementId`, `universe`, counts and strengths. Paradigm,
  kind and species ids are bounded here at 64 characters of `[A-Za-z0-9:_*.-]`, and a side's laws
  at 128 paradigms, duplicates refused.
- **Duplicate JSON keys** are not detected; `JSON.parse` keeps the last. `inputHash` is over the
  canonical parsed request, so it describes what was resolved.

## 7. What is deliberately not here

- No write-back, no ledger write (step 7.4 is the caller's).
- No formula fallback anywhere (step 7.3): a 5xx means the resolver is broken.
- No change to any rules package, so no golden fixture or balance baseline can move.
