<!--
Multiverse Mages — Copyright (C) 2026 Ann Kelner
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# The effects engine: modality, and the first effect that can end for good

**Status: `sustain` implemented and measured; four further gaps designed and not built.
Recorded 2026-08-14 on branch `effects-engine`, based on and measured against `origin/main` @
`9cfe582`.** `vision.md` is the vision of record. This implements the half of §4b that
`anti-requisites` did not, and answers half of one §13 open question.

## The question this change answers, and the one it refuses

`docs/design/deep-magic-set.md` authored thirty-seven deep workings and then said, in its own
words, that five capabilities they assume do not exist — so the real mechanic of each lives in the
gloss and *"nobody reads the effect arrays as the design."* The obvious response is a seventeenth
primitive, or a nineteenth, or a twenty-fourth.

That response is wrong, and the reason is visible in the gaps themselves. Take them in the
author's order:

| gap | the spell | what it actually asks for |
|---|---|---|
| a permanently-extinguishable effect | The Kept Fire | *when* an effect applies, and whether it can come back |
| a store that holds but cannot teach | The Archivist That Is Not a Person | *where* knowledge may sit and what that place forbids |
| correlated loss | The Draught of Common Knowledge | *how* instances die — together or independently |
| co-casting / caster counts | The Twelve-Handed Working | *how many* people the effect costs, standing |
| portal targets by unlikeness | group G | which universes exist to be reached |

**Four of the five are not new things to do. They are conditions on doing.** `direct-damage`,
`ward` and `research-rate` are verbs; every gap above is a mood or a tense. A new verb reaches
none of them, and a set of sixteen verbs was never the thing that was short.

So the change is a **richer effect record**, not a longer primitive list. The record gains one
optional block — `sustain` — carrying a standing condition and what happens when it lapses. It is
the first thing in the effect pipeline that makes an effect *cost* something continuously rather
than only paying out, which is the campaign's standing test: *an effect that adds an output
without adding a cost or a foreclosure is the thing to avoid.* A roster requirement is a
foreclosure by construction — the careers spent holding a working open are careers not spent on
anything else — and it retrofits onto the three hundred rate-stacking nodes already shipped, which
no new primitive could.

## Before any of that: a measured finding about what the engine already does

**The most-authored world-scale primitive in the content set is inert.** 55 of 300 nodes declare
`research-rate`. Nothing a mage knows can move the research rate: `world-step.ts` feeds
`deps.primitives.researchRate` only from `coordination/god/effects.researchMultiplierFor`, which
reads god blessing and encouragement constants. `teach-rate` (19 nodes) is the same. `scribe-rate`
(19 nodes) is worse — `content-set.ts` says in as many words that it is *"deliberately not
registered"* and `world-step.ts` passes it a frozen empty array.

This is not a reading of the code. It was measured, on `origin/main` @ `9cfe582`, with a
positive control, because a null result from a probe nobody has validated is worth nothing:

| arm | change to the shipped content set | run records vs control |
|---|---|---|
| A | control | — |
| B | every `research-rate` magnitude × 4 (55 effects) | **8 / 8 byte-identical** |
| C | every `resource-yield` magnitude × 4 (59 effects) | 8 / 8 byte-identical |
| D | every `researchCost` halved (300 nodes) | **differs**: `referenceNodesKnown` 66.1 → 100.0 |
| E | every `teach-rate` and `scribe-rate` magnitude × 4 (38 effects) | **8 / 8 byte-identical** |

Eight runs of `permissive-breadth` at 240 ticks, seed 20260811, cohort 12 / founding 4;
`provenance.contentHash` differs in every arm, so the edits demonstrably took. Arm D is the
positive control and it is the one that makes arms B and E mean anything: the probe *can* see a
change in research throughput, and it sees nothing at all when the authored research-rate
magnitudes move by a factor of four.

**Arm C is a null that must not be read as a finding.** `resource-yield` *is* node-driven —
`universe-effects.ts` gathers it — but the ten gate metrics are knowledge and population figures
with no materials series among them, so this probe has no positive control for the economic path
and cannot see it. That the reference run's population is also unmoved by quadrupled materials is
worth someone's attention; it is not established here.

The repository's own instrument agrees, and says it better: `npm run check:consumption` fails with
*"primitive(s) with no node-driven consumer: research-rate, scribe-rate, teach-rate"* and the
reason *"an authored effect on an unconsumed primitive reads as a rule and behaves as a comment."*
That job is `continue-on-error: true` in CI and is therefore red without anyone being told. The
five-arm probe above is the behavioural confirmation that the structural check was right.

**Nothing in this branch fixes `research-rate`, deliberately.** Wiring node-authored research-rate
into the world loop is a pure output boost with no opposing term — exactly the rate mechanic the
campaign says to stop building — and it would move every committed baseline at once. Whether the
300 shipped nodes' research-rate effects should become live, be deleted, or be re-authored as
something with a cost is **a decision for the author**, and it is now a decision with a number
attached rather than a suspicion.

## What was built

### The content shape

`node.json` gains an optional `sustain` block. Three fields, and the vocabulary is deliberately
small: every variant is a liveness obligation, because `schema-constraint-liveness` proves a
constraint by mutating shipped content that instantiates it.

```jsonc
"sustain": {
  "minHolders": 3,        // usable holders who must be standing at once
  "minHolderCells": 2,    // OPTIONAL: how many distinct schools they come from
  "onLapse": "suspend"    // "suspend" | "extinguish"
}
```

**A holder counts only if her instance would have contributed anyway** — held in a mind or a
palace, at or above the mastery activation threshold, in a cell the ruleset permits. Those are
`gatherEffects`' own four gates, reused rather than restated, so that a mage who cannot use a node
cannot nonetheless prop a ritual open with it, and so that there is no second notion of "has it"
for two call sites to answer differently.

**`minHolderCells` reads a school as a cell**, which is the reading `anti-requisites` established
and for its reason: no `school` entity exists anywhere in `content` or `state`, and inventing one
here would invent a concept the codebase has never had. A holder's school is the cell she holds
the most usable instances in, ties broken by the lowest node id and then the lowest cell id, so
the answer never depends on iteration order.

Counting the **union** of the holders' cells was the obvious alternative and is the wrong
measurement. Three mages who each know five cells span fifteen between them whatever their
training, so the floor would be satisfied by every roster that could ever exist — a constraint
that reads as live and proves nothing, which is the exact failure
`schema-constraint-liveness` was written to catch one layer down.

### What the loader refuses

- **A sustained node carrying an engagement-scale effect.** A roster is a fact about world time.
  `vision.md` §13 records that the first thing to settle about a ritual is whether it is
  raid-scale, world-scale, or both, *"because it decides which clock it runs on"* — and this is
  how content is stopped from settling it by accident. No caller in `rules-raid` gathers effects
  today, so no raid path needs an evaluator; if one is ever written, the gate throws loudly rather
  than guessing, because the condition is asked per instance and *before* the per-effect scale
  filter. Stating it that way round matters: "raid gathering filters them out first" would be
  false about this code.
- **A cell floor larger than the roster it applies to.** N holders cannot span more than N cells,
  so the condition would be unsatisfiable at every roster and the working would read, in play, as
  one that simply never functions.
- **A cell floor on a roster of one.** A statement about the composition of a group, applied to
  one mage, is a statement about one mage's breadth. §4b's argument is about groups.

### The one place the gate does not reach, stated rather than discovered

The gate lives in `gatherEffects`, and **two world-scale, node-driven consumers never gather.**
Read on this branch rather than inferred:

- `worship-yield` is spent by `yieldSources` in `packages/coordination/src/god/system.ts`, gated
  on `knowledge.instanceCount(nodeId) > 0` and nothing else — not location, not mastery, not
  legality, and not a sustain condition.
- `portal` is a presence check over living mages' held nodes in
  `packages/coordination/src/god/interventions.ts`'s `portalPlan`, which applies legality but not
  a sustain condition.

So a `sustain` block on a `worship-yield` or `portal` node passes the loader — both primitives are
world-scale — and is then **silently ignored**. That is precisely the failure class the
`research-rate` finding above describes, rebuilt one layer up, and it is the shape
`anti-requisites` warned about when it put its own check at `createInstance`: a check that does not
sit where every path converges is launderable.

Nothing is broken today, because both shipped sustained nodes carry only `build-rate` and
`resource-yield`, which do gather. `effect-sustain.test.ts` pins that, so the limitation cannot be
crossed by accident.

**Wiring the god phase is the author's decision, and it is not free.** The settlement runs at
step 0 of the world phase; the god phase runs elsewhere in the tick, and making worship-yield
consult a settlement raises an ordering question — does a working that lapses this month stop
paying favor this month or next — that should be answered with a measurement rather than by
whoever wires it first.

### The fifth gate

`gatherEffects` asked four questions; it now asks five, and the new one is the only one whose
answer is not a fact about the instance in hand. One mage's copy can be perfectly good and
contribute nothing because two other mages are not there. That is the point of it.

The evaluator is a parameter of the gather context, exactly as `cellOf` is, and for the same
reason: the roster is a fact about the whole universe's knowledge and about a persisted extinction
record, and `rules-magic` may reach for neither.

**Meeting a sustained node with no evaluator throws.** There is no default and there must not be:
reading it as holding makes an authored foreclosure inert while every test still passes, and
reading it as lapsed deletes an authored effect from a universe whose only defect is that one call
site was never wired. Neither is distinguishable from the intended behaviour by reading the call
site.

### Where the irreversible fact lives

`gather.ts` says of itself that instances are *read and never written*, and that is what lets one
function serve a memoized per-state read, a raid and a test fixture without any of them disagreeing
about whether the world moved. A lapse has to be *recorded*, so the transition lives in
`coordination/src/sustain.ts`, on the world clock, and `rules-magic` is handed only the answer.

`SUSTAINED_WORKING` — world schema revision **7**, an appended empty section, `SNAPSHOT_VERSION`
untouched — carries `nodeId`, `litTick` and `extinguishedTick`.

**`litTick` is the field the whole mechanic turns on.** Reading "condition not met" as a lapse
puts every `extinguish` working out on the tick it is discovered: one mage derives it, the roster
needed is three, and the working is gone before the university has finished writing it down. That
failure is silent, fires in every run, and **looks exactly like the rule functioning**. So a
working is only lapsed if it once held, and whether it once held is not derivable from any tick.

Settling happens before anything reads an effect. A working that lapsed this tick stops paying
this tick: settling afterwards would hand out the last month of a dead faculty's fire for free,
and a roster oscillating around the threshold would collect it every other month.

### What ships as content

Two nodes, both outside the v1 rectangle so the shipped reference gates cannot reach either.
Authoring them was **forced rather than chosen**, on the `anti-requisites` precedent: a schema
nothing instantiates cannot be proven live, and an unproven constraint is the decoration the
liveness suite exists to catch.

- **`rh-the-standing-timber`** (rego-herbam, tier 4) — `minHolders: 1`, `extinguish`. The node
  whose own shipped gloss already argued for the mechanic: *"hold the shape of seasoned timber for
  as long as it is under load."* The compulsion is the building. Let the last holder die untaught
  and every hall raised on it comes down, and the discipline has never raised another.
- **`mh-the-grown-beam`** (muto-herbam, tier 3) — `minHolders: 3`, `minHolderCells: 2`, `suspend`.
  Also already arguing for it: *"halls built this way cannot be repaired by anyone who does not
  also hold the working."* A collective working that can be reassembled.

**These are stand-ins and the author should expect to move them.** The workings the machinery was
built for are on `content/deep-magic` — The Kept Fire is `{minHolders: 1, onLapse: "extinguish"}`
and The Twelve-Handed Working is `{minHolders: 12, minHolderCells: …}` — and both have all-world
effect arrays, so both are expressible today without a single further change. Retrofitting two
existing nodes rather than authoring new ones was chosen so that no node-count pin moved and the
only content-side diff is one `contentRevision`.

## What it measured

`npm run verify:nosweeps`: **4,557 passing across 328 files, zero failures.** The control run of
the same command on `origin/main` in the same worktree was also green, taken before any edit.

### Every shipped baseline is byte-identical

All three gates report `baseline-invalid` on `provenance.contentHash` — correctly, since the
content did change — and no baseline is re-recorded. The deltas are read as measurements.

| gate | metrics compared | every delta |
|---|--:|---|
| `balance-gate` (60t, 200 runs) | 9 | **0.00000** |
| `balance-gate-horizon` (240t, 200 runs) | 10 | **0.00000** |
| `balance-gate-agency` (240t, 64 runs, 8 strategies) | 88 | **0.00000** |

Including `permissive-breadth`, which permits the whole grid: `referenceNodesKnown` 68.50 →
68.50.

### The recorded reference session: one leaf moved, and it is not a run

The world schema gained a section, and a snapshot section is inside the hashed header, so
`ui/session.json`'s `snapshotHash` moves. A fresh 400-tick recording at seed 20260813 was compared
against the committed one **leaf by leaf**: exactly one leaf differs, `provenance.snapshotHash`.
All 401 observation frames, the layout and the content block are byte-identical.

That is the sharpest available statement that the reference universe's behaviour did not move.
`npm run goldens:regen` was not run and must not be.

### Where the mechanic does bite, and the instrument that shows it

**A gate delta of zero is not evidence either way here, and saying so is the point.** The shipped
gate metrics are knowledge and population figures; both sustained nodes carry economic primitives;
and the probe above established that this metric set cannot see the economic path at all. A sweep
result would be a null that means nothing.

The honest instrument is directed, and it is committed:

- `packages/coordination/test/unit/sustained-workings.test.ts` — a working that has never held does
  not extinguish on the tick it is discovered; `litTick` is written once and not rewritten; a
  roster cannot be padded with a shelved book or a novice below the threshold; an extinguished
  working **stays out when a later generation learns it from the books**, which is the assertion
  `extinguish` exists to make and which no single-tick test can make; a `suspend` working lapses
  and resumes; and the wire test — a holding working's yield reaches
  `universeEconomyBonuses.contributingNodes` and an extinguished one's does not.
- `packages/rules-magic/test/unit/effect-sustain.test.ts` — the fifth gate drops every effect of a
  node that is not holding, refuses to guess with no evaluator, leaves unsustained nodes alone
  whatever the evaluator says, counts holders rather than instances, and reads a school as a
  principal cell rather than as a union.
- `packages/content/test/unit/sustain-invariants.test.ts` — the three loader refusals.

## The four gaps this change does not close

### Correlated loss — designed, not built, and more expensive than it looks

The premise in the brief is wrong in a way that matters: **loss is not a per-instance independent
roll today.** `decay.ts` takes no `rng` at all, and says so as a design constraint — *"a decay roll
would have to belong to some stream, and every instance's forgetting would then jostle the draw
ordinals of whatever else shared it."* Instances die deterministically, by decaying to zero, by
their holder dying (`destroyInstancesHeldBy`, one mortality roll per mage on stream 2), or by a
book burning (one roll per shelved grimoire on stream 5).

So mortality already *is* correlated loss, per mage. The Draught wants it per *node*, across
mages: one bad season takes a shared layer that many people held. That needs a shock pass that
does not exist, and it is the only one of the five gaps that needs **a new RNG stream** — the
registry's next free id is 12, and appending is free precisely because a stream is a pure function
of `(rootSeed, subsystemId, tick[, actorKey])` with no shared cursor to perturb. The acid test is
stated in advance: a run with no correlated content must be byte-identical before and after.

The natural content shape is a node-level `lossCorrelation` flag beside `sustain`, since both are
modality. It is the largest of the four and it was ranked last for that reason.

### A store that holds but cannot teach — designed, cheap, not built

`LOCATION_KIND` lives in `packages/state/src/enums.ts`, not `components.ts`, and appending a fifth
value costs **no schema revision**: `locationKind` is a `u8` column and no section changes.

The whole question funnels through one predicate, `isHeldLocation` in
`rules-magic/src/instances/subsystem.ts`, which today answers six different questions at once:
what decays, what the prerequisite index counts, what dies with its holder, what may be taught
from, what may be scribed from, and what satisfies a prerequisite. **Teachability is decided in
exactly one place** — `heldMastery` in `teaching.ts` — and scribing inherits that answer.

So the Archivist is a predicate split: keep `isHeldLocation` for decay, the index and
perishes-with-holder; introduce `isTeachableLocation` used by `heldMastery`; exclude the new kind
from `CONTRIBUTING_LOCATION_KINDS` and from `holdsUsable`. That gives *"unburnable, undying,
word-perfect, and nothing in it can ever be a prerequisite or a lesson"* exactly. The raid-side
half — unlootable, unburnable — is engagement scope and should stay out of the same change.

**One decision belongs to the author**: whether an Archivist's copy counts for *node existence*.
If it does, a universe with one can never lose a node and rediscovery is dead; if it does not, the
Archivist saves nothing. The gloss says *"universities that field one stop losing knowledge and
stop deriving it"*, which argues for counting — and that makes the Archivist a direct answer to
the `archivist` strategy that F3 measured as indistinguishable from passive control.

### Co-casting — half answered, and the half that is answered is the load-bearing one

`minHolders` delivers *"losing one mage is categorical rather than a slowdown"*, which §4b names
as the whole point of collective magic. What is **not** answered is §13's own first question:
whether a ritual is raid-scale, world-scale, or both. This change implements world-scale and the
loader forbids content from implying otherwise. **The ruling is the author's**, and it is now a
ruling about one field's permitted scales rather than about an unbuilt mechanic.

Two further judgements are the author's:

1. **Whether a school is a cell.** `minHolderCells` assumes it, following `anti-requisites`. If the
   author would rather a school were a technique, or a named region, the reading changes in one
   function.
2. **Whether the anti-requisite graph should feed it.** §4b's ideal is *"casters from mutually
   exclusive schools"* — strictly stronger than "different schools", and expressible the moment
   `anti-requisites` and this branch are both on `main`, since `cell.json`'s `excludes` is exactly
   the relation needed. It is not implemented here because the graph does not exist on `main` yet.

### Portal targets by unlikeness — not an effects-engine problem

Group G's four nodes need a **bubble**, which supplies `portalTargets` and which nothing in the
tree has. That is `openspec/changes/colonization`'s, and `vision.md` §8b already says the bubble is
the urgent piece. No amount of effect-record machinery reaches it: an effect can gate raid
initiation (`portal` already does) but cannot invent destinations. Building a `portal-distance`
primitive before the bubble exists would produce a magnitude nothing reads — the exact shape of
the `scribe-rate` finding above, authored deliberately.

`contracts.md` §1.6 also forbids a primitive that modifies `portalStability`, and nothing here
approaches it.

## What is deliberately not claimed

- **That any of this is balanced.** Both sustained nodes are `tuningStatus: "untuned"`, like all
  300, and `minHolders: 1` / `minHolders: 3` are placeholders in the same sense every magnitude
  in the set is.
- **That the strategy space gained an axis.** Every gate metric is unmoved and the honest reason is
  that the gates cannot see the primitives involved, not that the mechanic is weak. A tournament
  that could tell would need a materials-sensitive metric, which §7's registry does not have.
- **That the two shipped nodes are the right ones.** They are stand-ins chosen to move no count
  pin. The workings this was built for are on `content/deep-magic` and are expressible unchanged.
- **That `research-rate` should be wired.** The finding is that it is not. What to do about
  fifty-five nodes' worth of decorative magnitude is a release-scope decision and it is the
  author's.
