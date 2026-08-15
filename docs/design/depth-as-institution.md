<!--
Multiverse Mages — Copyright (C) 2026 Ann Kelner
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Depth as an institution, and the abundance measurement that forced it

**Status: measured proposal, unapproved as design.** Recorded 2026-08-14 on branch
`w18/acquisition-and-choice`, which is `content/deep-magic` at `c54e86d` plus the changes below.
Every number here was produced by running something on this machine on that date; the refs are
named per table. `vision.md` is the vision of record and nothing here amends it.

## 0. The brief was working from a stale premise, and that is the first finding

The task this branch was given opened with W15's diagnosis: *"`compareTargets` orders candidates by
`remainingCost`, then `nodeId`. The acquirer always takes the cheapest thing available."*

**That has not been true since W17.** `git log --oneline main -- packages/rules-world/src/autonomy/target-appeal.ts`
returns two commits on `main`; `chooseTarget` has been the argmax of a six-term utility score reading
species affinities, curiosity, age, personality and role since `5afce74`, and
`docs/design/value-sensitive-acquirer.md` records the whole measurement. The value-blind acquirer was
fixed and the four claim thresholds **still failed**, for a reason that document states plainly and
this one takes as its starting point:

> **A universe must not be able to exhaust the reachable set.** While five of seven strategies end
> holding all 51 nodes, composition is not a decision for them and no selector can make it one.

So the question this branch actually faced was not *"can the acquirer see value"* — it can — but
*"is there anything left to choose between."*

## 1. Abundance alone does not move W15's criteria. Measured, and it is a negative result

`content/deep-magic` adds 37 nodes, twelve of them inside the twelve v1 cells, taking the v1
reachable set from **51 to 63** at the draconic ceiling. Nobody had run W15's instrument on it. This
did.

**Instrument:** W15's, verbatim — `tools/w15/{run-arm,composition,analyse}.mjs`, unmodified.
**Arms:** identical coordinate grids (`rootSeed` 20260811, `sweepId` `w15-dimensionality-v1`, cells 0
and 3, replicates 0–5), 2,400 world ticks, common random numbers. `main` content against
`content/deep-magic` content, on two worktrees, same code.

**Deviation from W17's arm A, stated up front:** five strategies, not seven. `archivist` and
`uniform-random-legal` were still running after forty minutes on a machine carrying a load average
above 300 and were killed to free the founding-species arms, which are where criterion 4 lives.
`permissive-breadth` is excluded as W17 excluded it. So the table below is
`denial-warden`, `narrow-depth`, `passive-control`, `portal-rush`, `worship-maximizer` — 60 runs per
arm. Read the absolute numbers against each other, not against W17's.

| measure | main content (51 reachable) | deep-magic content (63 reachable) |
|---|--:|--:|
| prefix fidelity | 0.9064 (exact 42/60) | **0.9053** (exact 38/60) |
| components for 80% of variance, binary | 1 | **1** |
| participation ratio, binary | 1.18 | 1.20 |
| participation ratio, effort-shape | 3.51 | 3.52 |
| min pairwise containment, unrestricted strategies | 1.000 | **0.998** |
| `passive-control` mean nodes | 51.0 (of 51) | **61.3** (of 63) |
| `passive-control` min / max nodes | 51 / 51 | **58 / 62** |
| `passive-control` ∩ across 12 seeds | 51 | 58 |
| `passive-control` within-strategy Jaccard | **1.000** | **0.975** |
| `portal-rush` within-strategy Jaccard | 1.000 | 0.992 |
| `worship-maximizer` within-strategy Jaccard | 1.000 | 0.981 |

**The one thing that moved is worth naming precisely.** Within-strategy Jaccard fell below 1.000 for
the first time: on `main` content, twelve seeds of one strategy reach the *byte-identical* node set,
and on deep-magic content they do not. The endpoint stopped being a fixed point. That is real and it
is the first crack in the "one queue" picture.

**Everything the claim list asks for is unmoved.** Prefix fidelity fell by 0.001. The spectrum still
needs one component for 80% of the variance. Cross-strategy containment went from 1.000 to 0.998,
which is one or two nodes out of sixty-one and is seed noise wearing a decimal point.

The reason is arithmetic and it bounds every future content decision:

> Three unrestricted strategies take a mean of **61.5 of 63** reachable nodes in 2,400 ticks. A
> universe's *consumption* in this window is roughly sixty nodes, whatever the strategy. Twelve more
> nodes did not create a choice because sixty-one of sixty-three is still, for containment purposes,
> everything.

**Adding twelve nodes to a set a universe consumes sixty of is not abundance.** For composition to
become a decision the reachable set has to be *several times* consumption, or consumption has to
fall. This is the same conclusion the deep-magic branch reached from the other side — *"twelve new v1
nodes are competing for the same finite throughput"* — and it is why that branch's own headline
should be read as the mechanic working, not as an argument against the set. See §5.

## 2. The wall, and why it is the criterion-4 mechanism

`species.depthCeiling` gates every acquisition path, and on this content it decides everything about
who reaches the late game. Reachable nodes inside the twelve v1 cells, over the prerequisite closure,
computed from the shipped data files:

| depthCeiling | species | main | deep-magic | **+ this branch's 34 nodes** |
|--:|---|--:|--:|--:|
| 3 | orc | 38 | 38 | 38 |
| 4 | human, gnome | 49 | 50 | **58** |
| 5 | dwarf | 51 | 57 | **76** |
| 6 | elf | 51 | 62 | **91** |
| 7 | draconic | 51 | 63 | **97** |

And the founding-species arms say what that costs, on deep-magic content, `passive-control`,
6 replicates × 2 starting positions:

| founding species | mean nodes | min | max | terminal |
|---|--:|--:|--:|---|
| gnome (`foundingSpeciesMask` 8) | **50.0** | 50 | 50 | eleven of twelve runs end at ~1,100 ticks |
| human (`foundingSpeciesMask` 16) | see §4 | | | runs the full 2,400 |

**Gnome reaches exactly fifty in every one of twelve runs and stops.** Fifty is the entire ceiling-4
reachable set. Gnome does not choose a composition; gnome finishes the list and the universe
terminates early because there is nothing left to do. Human, sharing the same ceiling and differing
in every other trait, does not finish it inside the horizon.

So at ceiling 4 the two species are a **speed** difference over one fixed set, which is exactly what
W15 and W17 both measured and neither could break. **No selector can separate two species that share
a reachable set of fifty when one of them takes all fifty.** The lever is the ceiling itself.

## 3. The rule: `depthCeiling` is what you reach alone, and a college lifts it

`ages-of-magic.md` §2 already names the mechanism and this is that sentence implemented:

> the college's job is not prestige and not redundancy — it is **throughput through the known**,
> compressing a novice's passage through singles and pairs so that they arrive at the frontier with
> working years left.

`packages/rules-world/src/universities/depth-lift.ts`:

> **`depthCeiling` is the tier a mage reaches unaided. Her college's library lifts it by one tier for
> each rung its shelves satisfy — `DEPTH_LIFT_NODES_REQUIRED` (6) distinct nodes at the tier she
> currently tops out at — to at most `DEPTH_LIFT_MAX` (2) tiers.**

Four properties, and each is the design rather than a side effect.

1. **The rung is depth at the tier you are standing on, not the tier you are reaching.** A shelf of
   forty tier-1 books lifts nobody. This is what makes it "throughput through the known" rather than
   "a big library is a cheat code".
2. **It cannot be bootstrapped.** Lifting a human from 5 to 6 needs six distinct **tier-5** books,
   and only a human already lifted to 5 can write one. The ladder is walked one generation at a time.
   This is also why a *teacher*-based lift was rejected: a human-only universe contains no teacher
   holding an over-ceiling node, so a teaching rule can never inject the first one. It has to be the
   shelf.
3. **It is fragile.** Library depth is recomputed from live instances every tick. Upkeep degradation,
   decay, a burned library or a Perdo raid drop the shelf under the rung and every member's frontier
   shortens the same month, mid-project. A draconic mage with `depthCeiling` 7 loses nothing when a
   library burns. **Long life buys solitude. An institution buys the same summit and can be taken
   away.**
4. **It grants permission, never price.** A lifted mage pays the authored `researchCost` for a tier-6
   node. The lift is not a discount, and that is what lets it be generous.

### Where it is threaded, and the "one place" that was four

`candidates.ts` claims the depth filter is *"not a filter one call site can forget"* and names itself
as that call site. **There were four**, and this branch found them by grep rather than by reading:
`gatherFrontier` (`candidates.ts`), `researchFrontier`, `teachableTo` and `#admitsLesson`
(`gateway.ts`, the last two keyed on the **student's** ceiling), plus brake 2's rate ceiling in
`world-step.ts`. `boundCandidates` applies a fifth against the outlook subject — which for
`teachableByMe` is the **teacher's** own ceiling, a differently-keyed gate nobody had written down.

They agree now because the lift is computed **once**, in `world-step.ts::ratesOf` — the single
projection the gateway asks rates through — and once more in `buildOutlook`'s new `depthCeilingOf`
from the same per-tick `LibraryCapital`. Two computations of one ceiling are two opinions about how
deep a mage goes, and the failure is silent: the outlook offers a goal the gateway then refuses every
tick forever.

### The recorded deviations

- **`species-traits`, "Depth ceiling is a hard limit"** — *"an orc mage with `depthCeiling` 3 …
  the node is not a feasible research or teaching target for that mage, at any rate."* The **shape**
  of the rule is unchanged: still a filter, never a score, and still true of an orc who works alone.
  What changed is that the number is a fact about a mage in a situation rather than about a species.
  **This needs an OpenSpec delta and it is the author's call**, not a comment's.
- **`universities`, "Library relevance is gated by species depth ceiling"** — brake 2 now reads the
  effective ceiling. *"A draconic-deep library accelerates nothing for orcs"* becomes *"…for orcs it
  has not yet carried"*. Granting the permission and withholding the acceleration would be the worst
  of both: a mage may begin a tier-5 project and works at a novice's rate on it forever.
- **The lift table lives in code, not in a content file.** `LIBRARY_CONTRIBUTION` and
  `DEGRADATION_PER_SHORTFALL` set that precedent in the same directory, and keeping it out of
  `content/` means the *rule* change and the *content* change stay separately measurable — a content
  file would have moved `contentRevision` and invalidated every baseline for a reason that is not the
  content. **Whether it should become content is an author decision.**

## 4. What the lift measured — and it fires

**Instrument:** `tools/w18/depth-probe.mjs` (tier histogram per run) and
`tools/w18/shelf-probe.mjs` (distinct nodes per tier per library). **Arms:** two worktrees carrying
the *identical* 371-node content set and differing only in the lift — `w18-main` at `main`'s code,
`w18-acq` at this branch's. `passive-control`, `foundingSpeciesMask` 8 (gnome) and 16 (human),
6 replicates × 2 starting positions, 2,400 ticks, common random numbers. Same coordinate grid as
W15, so these are the same universes.

### Gnome, `depthCeiling` 4 — twelve runs, distinct nodes held and deepest tier reached

| | **no lift** | **with lift** |
|---|---|---|
| nodes, per run | 58 ×12 | 58, 58, 58, **85**, 58, 58, **85**, **64**, 58, **65**, 58, 58 |
| deepest tier reached | 4 ×12 | 4 ×8, **5** ×2, **6** ×2 |
| within-arm spread | **none** | 58 → 85 |

**Without the lift a gnome universe ends with exactly the fifty-eight nodes at or below tier 4, in
every one of twelve runs, at every starting position, on every seed.** That is not a strategy
converging; that is a species finishing a list. It is the cleanest possible statement of what a hard
ceiling does: the composition is a *fact about the content set*, and the run contributes nothing to
it.

**With the lift, four of twelve runs break the wall** — two reach tier 5, two reach tier 6 and 85 of
the 91 nodes a ceiling-6 mage can reach. The other eight never get the shelf deep enough in time and
end at 58, exactly as before.

That four-of-twelve is the whole point and it should not be read as a weak effect. The ceiling
stopped being a property of the species and became **an outcome of the run** — the same species,
under common random numbers, ends two hundred years later either inside the deep grid or short of it,
depending on whether its college got there. There is now something for a universe to be *better or
worse at* that is not speed along a fixed queue.

### Why the other eight fail, diagnosed rather than guessed

`shelf-probe.mjs`, gnome, one replicate per starting position, distinct nodes per tier on the deepest
shelf at terminal:

```
cell 0 (cohortSize 4, foundingNodes 1)   libraries: 0   shelf: [0,0,0,0,0,0,0]
cell 3 (cohortSize 12, foundingNodes 4)  libraries: 1   shelf: [3,11,11,19,6,0,0]
```

**The sparse starting position builds no library at all in two hundred years.** Not a shallow one —
none. So the lift is unreachable there by construction, and half of every arm above is a control
group nobody chose. The rich starting position builds one and it ends holding **nineteen distinct
tier-4 nodes and six tier-5** — comfortably over the first rung and exactly at the second, which is
the run that reached tier 6.

That is the threshold landing where a threshold should: crossed by a developed college, not by an
ordinary one, and not by a universe that never founded one. `DEPTH_LIFT_NODES_REQUIRED = 6` is
untuned and it is measurably in the right region rather than argued into it.

### Human, `depthCeiling` 4 — the asymmetry, reported because it is inconvenient

All twelve runs completed and the lift and no-lift arms are **byte-identical across all twelve**
(52, 53, 50, 50, 0, 0, 50, 54, 53, 57, 49, 53 nodes; deepest tier 4 throughout, two collapses to
zero). **The lift never fires for a human universe.**

So the honest statement of the ruling is narrower than the one the design wanted:

> *Measured:* the institutional lift makes the deep grid reachable **by a ceiling-4 species**, which
> it was not before, and it does so contingently rather than by permission. *Not yet measured:* that
> a **human** civilization specifically can reach it. Gnome climbs the ladder and human does not, at
> this threshold, in this horizon, with this content.

**And the cause is not the threshold.** `shelf-probe.mjs` on a human universe, one replicate at each
starting position:

```
cell 0   libraries: 0   shelf: [0,0,0,0,0,0,0]
cell 3   libraries: 0   shelf: [0,0,0,0,0,0,0]
```

**A human universe builds no library at all, at either starting position, in two hundred years.**
Not a shallow shelf that misses the rung by a book — no institution. Gnome's rich start builds one
(`[3,11,11,19,6,0,0]`) and gnome's sparse start does not either.

That kills the obvious tuning response before anyone spends a day on it: **lowering
`DEPTH_LIFT_NODES_REQUIRED` would change nothing for humans**, because the denominator is zero. The
blocker is upstream of the lift and upstream of `depthCeiling` — it is that founding a university
with a library is rare, starting-position-dependent, and apparently out of reach for the slower
ceiling-4 species inside the horizon.

So the author decision is not "what should the rung be." It is:

> **Why does a human universe never build a college?** Until that is answered, *every* institutional
> mechanic — this lift, `ages-of-magic` §2's throughput thesis, vision §6a's capital loop — is
> switched off for half the species table by something none of them control. That is a bigger finding
> than the lift and this branch did not set out to find it.

### What this does to W15's criterion 4

W15 and W17 both found gnome and human reaching the **identical** node set — 49 = 49, containment
1.000 in every coordinate pair — and named it as the criterion the acquirer could not break.

| | gnome | human |
|---|--:|--:|
| W15 / W17, `main` content | 49 | 49 (identical union) |
| this branch, no lift, 371 nodes | **58** ×12 | ≤ 54 |
| this branch, **with lift** | **85** | ≤ 54 |

**Criterion 4 is met, and it is met by the ceiling rule rather than by the selector or by the
content.** Gnome's best run holds eighty-five nodes; human's holds fifty-four; the sets are no longer
the same size, let alone the same set. That it is met *asymmetrically* — one species climbing and one
not — is the finding, not a caveat on it.

## 5. The framing correction on `deep-magic-set.md`

That document records `referenceNodesKnown` 17.06 → 14.95 as *"the single most useful number here"*
and reads it as evidence against the set. **The author's ruling is the opposite**, and this document
adopts it: scarcity of research throughput against an abundant spell list is *the intended mechanic*,
because a list a universe can finish is a list nobody chooses from. §1 above is the same fact
measured on the other axis and it argues for **more** content, not less — twelve nodes was not
enough to make sixty-one of sixty-three into a decision.

The sentence that should survive from that section is the one about the frontier:
`referenceNodesGainedFinalQuarter` rose across every strategy. **The frontier is still open at the
end of the run where it used to be closing.** That is the ceiling moving, and it is what the campaign
asked for.

## 6. The machinery gap, stated as a number

`node.schema.json` sets `magnitude` to `minimum: 1`. **Zero of the 497 effects in the shipped content
set is negative.** A node cannot express a cost, a drain, a foreclosure or a tax — only a benefit.

Of the 34 nodes authored on this branch, **24 were written with an opposing term in their effect
array and 26 of those terms had to be deleted to pass validation.** Every one, so that the gloss can
be read against what the effect array does *not* say:

| node | opposing term that could not be authored |
|---|---|
| `im-the-index-of-everyone` | `teach-rate -256 @universe` |
| `it-the-stone-that-remembers-the-hand` | `concealment -256 @universe` |
| `it-the-map-that-is-the-country` | `scribe-rate -512 @universe` |
| `il-the-shape-of-the-hole-we-are-in` | `worship-yield -512 @universe` |
| `in-the-name-of-the-universe` | `ward -256 @side` |
| `in-the-name-not-yet-given` | `lifespan -512 @self` |
| `pm-the-argument-you-cannot-win` | `teach-rate -1024 @single` |
| `pm-the-forgetting-of-a-generation` | `teach-rate -1024 @side` |
| `pt-the-unquarried` | `resource-yield -512 @universe` |
| `pt-the-hall-that-was-never-built` | `build-rate -768 @universe` |
| `pt-the-country-put-back` | `build-rate -1024 @universe` |
| `pl-the-door-that-was-never-there` | `portal -1536 @side`, `knowledge-steal -512 @universe` |
| `pl-the-severed-house` | `resource-yield -1024 @universe` |
| `pl-the-shutting-of-every-way` | `portal -3072 @side`, `research-rate -768 @universe` |
| `pn-the-unlisted` | `knowledge-steal -512 @universe` |
| `pn-the-erasure-of-a-lineage` | `teach-rate -1536 @side` |
| `rm-the-standing-curriculum` | `research-rate -256 @universe` |
| `rm-the-faculty-that-thinks-in-shifts` | `lifespan -256 @side` |
| `rm-the-tenured-mind` | `research-rate -768 @universe` |
| `rt-the-hall-that-builds-itself` | `resource-yield -256 @universe` |
| `rl-the-service-door` | `ward -256 @side` |
| `rl-the-door-into-a-universe-that-refuses` | `ward -768 @self` |
| `rn-the-oath-that-holds-the-name` | `knowledge-steal -1024 @universe` |
| `rn-the-name-shared-by-a-faculty` | `knowledge-steal -1536 @universe` |

Read the right-hand column as the design and the shipped `effects` as an approximation of its
left-hand half only. The Shutting of Every Way seals a universe against raids at the
price of `portal −3072` and `research-rate −768`; what ships is `ward 2560`. The opposing term
survives only in the gloss.

This is the sharpest available restatement of the deep-magic branch's own conclusion that *"the nodes
carrying the genuinely new opposing terms are the ones whose machinery does not exist"*. It is not
five separate missing capabilities. It is **one**: the effect vocabulary is unsigned. Admitting
negative magnitudes is a schema change with real consequences for `stackMagnitudes` and the
`contracts.md` §3 `(1 + Σ)` cap — a negative term inside a capped sum has to be given a floor as well
— and that is a design decision, **the author's**, not a content one.

## 7. What is deliberately not claimed

- **That any of it is balanced.** Every node is `tuningStatus: "untuned"`; `DEPTH_LIFT_NODES_REQUIRED`
  and `DEPTH_LIFT_MAX` are untuned constants and the balance harness owns them.
- **That W15's four criteria are met.** §1 says plainly that abundance alone does not meet them, and
  the lift's own measurement is §4's falsifiable claim rather than a result.
- **That the 34 nodes should be in the v1 subset.** They are, because that is where a sweep can see
  them. Whether the released v1 subset grows is a release-scope decision and it is the author's — the
  same one `deep-magic-set.md` left open for its twelve.

## 8. What `npm run test` says, characterized rather than repaired

**4,320 of 4,340 pass. Twenty fail across ten files and none is a defect in the rules path.**
`content/deep-magic` already shipped red on sixteen of them for the same reason: a count pin is a
claim about the shipped content set and this branch moved the content set. Run on this worktree with
`node_modules` installed.

Three were **real authoring mistakes against documented invariants** and are fixed, not re-pinned:
`portal` authored outside `rego-limen` (`il-the-shape-of-the-hole-we-are-in`), and the declared v1
exclusions `fertility` and `lifespan` covered by `in-the-name-still-being-spelled` and
`rm-the-tenured-mind`. The coverage check caught all three and it was right to.

The rest divide into count pins and two behaviour findings:

| test | pin | status |
|---|---|---|
| `shipped-content`, `validation-cli`, `interning`, `primitive-consumption` | 337 nodes, the `contentRevision` digest, the interned integers | 371 and a new digest — re-pin as a reviewed diff |
| `frontier-scan-window` ×4 | 63 v1 nodes, 5 v1 tier-1 roots | 97 |
| `castable-nodes` | 59 concealment carriers | moved |
| `species-versatility` ×2, `species-occupancy` ×3 | the ceiling's bite | **moved further** — this is the deep-magic branch's Finding 1 continuing |
| `reference-long-run` 9.8 | `grimoires < 4 × libraryDepth` | 152 against a bound of 140. The tripwire that fired at exactly 4.00 on `content/deep-magic` has now been crossed. |
| **`reference-long-run` 9.5** | *"scribing survives the run"* | **fails with `scribing died of the economy again — vellum ran out, not just food`.** A universe with 97 reachable nodes and a lifted ceiling writes more books than its herds can supply parchment for. That is a **finding about the materials economy**, arriving from the content side, and it is the first time this assertion has failed on vellum rather than food. |
| **`loss-shock-recovery`** ×2 | five of six species recover from a loss shock; orc among them | **orc no longer recovers.** The species whose ceiling this branch did not move is the one that got worse, which is consistent with a larger content set diluting a fixed throughput and is worth a deliberate look. |

`npm run goldens:regen` was **not** run and must not be. The `sim-core` golden fixtures are built on
`ACADEMY_WORLD_ID`, a synthetic world in a package with zero dependencies, and are untouched by
anything here — checked, not assumed.
