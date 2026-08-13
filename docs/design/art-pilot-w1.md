# Style bible pilot — first run

*The pilot `docs/design/art-plan.md` §5 schedules for "≤ 0.10.0". Run 2026-08-12 against the
PixelLab MCP. Its job was not to produce art and not to pick a direction — it was to establish
direction for human review and to measure how much review the full set will demand (§7, open
question 1). This document records what it measured. **Nothing here is a decision**; §4 makes human
review of the contact sheet mandatory, and the contact sheet is `assets/candidates/style-bible/`.*

---

## 1. What was run

One class generated wide, per §5's "generate a class wide and pick, rather than generate narrow and
refine." Subject held fixed across all eight candidates so the sheet isolates style rather than
confounding it with subject drift.

Fixed description: *"elderly dwarf archivist, long white beard, brass spectacles, deep maroon
scholar robe, vellum grey tunic, holding a heavy leather-bound grimoire, muted ink and vellum
palette, warm lamplight, low saturation"* — a §2 style brief expressed entirely as prompt text, which
turned out to be the thing under test.

Fixed parameters: `size=64`, `view="low top-down"`, `n_directions=8`, default proportions,
`text_guidance_scale=8.0`.

| | mode | outline | shading |
|---|---|---|---|
| A1 | standard | single color black | flat |
| A2 | standard | single color black | medium |
| A3 | standard | selective | flat |
| A4 | standard | selective | medium |
| A5 | standard | lineless | flat |
| A6 | standard | lineless | medium |
| B1 | v3 | single color black | *(ignored by v3)* |
| B2 | v3 | selective | *(ignored by v3)* |

Every candidate has all eight rotations on disk with a manifest recording prompt, mode, parameters,
character ID, date and source URLs — §4's "an asset you cannot regenerate from recorded inputs is an
asset you cannot iterate on."

## 2. Cost, and the confirmation that cost is not the constraint

**10 generations** for 8 candidates × 8 directions = **64 sprites**. Six standard candidates cost
1 generation each; the two v3 candidates cost 2 each. Balance moved 6,895 → 6,885 of 10,000.
Wall-clock was about eight minutes, mostly queue time, all eight running concurrently.

§5 predicted "generation volume is free, and the real constraint is human review throughput." That
is now measured rather than assumed: at this rate the entire v1 set — glyphs, portraits, species
sprites, institutions, tilesets — costs low hundreds of generations even at ten attempts per
accepted asset. **The 10,000 budget is not a constraint on anything this project will do.**

Two things follow. First, the pilot should have been wider: eight candidates cost ten generations,
so there was no reason not to run twenty-four. Future rounds should generate far wider than feels
necessary. Second, the review gate is the whole cost, and §4's claim about it is now demonstrated —
see §4 below.

Note the credential is shared rather than private to this repository: roughly 3,100 generations of
the 10,000 were already spent before this project's first one. Remaining balance is therefore not a
figure this project alone controls, which does not matter at the burn rate measured above but would
if anything ever generated at volume.

## 3. What the sheet shows

**The word "dwarf" did nothing.** All eight candidates are tall, slender, human-proportioned old
scholars. Not one reads as a dwarf. Proportions were left at the default preset and the description
was expected to carry species — it does not, in any mode, at any outline or shading setting.

This is the most consequential result, because §3.2 requires **six species that read as distinct**
(Human, Elf, Dwarf, Draconic, Gnome, Orc) and species is not decoration — dwarven grimoires resist
destruction (§3.3) and a 700-year elf ages differently from a human (§3.2). If species does not read
at a glance, mechanics the player is supposed to reason about become invisible. `create_character`
exposes a `proportions` parameter with presets (`chibi`, `cartoon`, `stylized`, `realistic_male`,
`realistic_female`, `heroic`) and a custom form taking explicit `head_size` and limb values. **Species
differentiation has to be built there, not in the prompt**, and that should be settled before any
portrait or sprite is accepted.

**The palette came out inverted from §2's rule.** §2 asks for ink, vellum and lamplight as the
ground, "muted, warm-neutral, low saturation, so that magic reads as the only saturated thing on
screen." Every candidate is dominated by a saturated maroon robe. The most saturated thing on the
screen is a scholar's coat, and no magic is present at all. The prompt asked for low saturation in
those words and did not get it.

So §4's "forced palettes per form" is not a refinement to apply later — it is **load-bearing from the
first accepted asset**. `create_character` has no palette parameter, which is exactly the gap §4
anticipated when it said to call the REST API directly "for anything the MCP does not cover — forced
palettes, style references, inpainting." That path needs to be proven before the real set is
generated, and it was not exercised here.

**The grimoire is not reliably present.** The held book appears in some rotations and vanishes in
others within the same candidate. §3.3 makes knowledge-bearing objects a motif that must read as
"the same substance in different vessels" — a prop that survives only some directions cannot carry
that. It wants to be an overlay composited at runtime, in the same spirit as §3.2's role marks
("four assets instead of twenty-four"), or the character has to be authored holding it in a way the
rotation preserves.

**Mode is a style choice, not a quality dial.** A1–A6 differ from each other far less than the A rows
differ from B1–B2. The v3 candidates have a different silhouette, warmer earth tones, a legible book,
and hood/hat shapes the standard rows do not produce. They are not the same character rendered
better — they are a different look. **The style bible has to pin the mode**, and choosing it is
choosing the game's visual identity, so it belongs in front of a person.

**The soft style hints are nearly inert.** Outline and shading barely separate the six standard
candidates. Both parameters are documented as "soft guidance," and the sheet confirms it. The axes
that actually move the output are **mode, proportions, and palette** — which is a useful correction,
because those are the three the prompt cannot reach and the two remaining rounds should be spent on.

**Canvas size is not sprite size, and it is not constant.** §2 states "64×64 for character sprites."
`size=64` produced **92×92** PNGs in standard mode — PixelLab adds ~40% canvas for animation room —
and the v3 candidates came out at **124×124** and **116×116**, differing from each other. A client
built to §2's 64×64 would be built to a number no asset on disk has. Either §2 should say "64px
character on a ~92px canvas," or the pipeline should crop to a declared box. The inconsistent v3
canvases matter more: a sprite pipeline wants one canvas per class.

## 4. The review gate, as measured

§4 claims style drift is "invisible asset-by-asset and obvious in a grid." That is now demonstrated
rather than asserted. Every candidate is individually a competent pixel-art wizard, and any one of
them viewed alone would pass. The dwarf failure is only visible because eight are side by side and
none of them is a dwarf — and it is the single most important thing the pilot found.

The contact sheet is therefore not a convenience. **It is the instrument**, and the pilot's practical
recommendation is that no asset class should ever be reviewed except as a full sheet.

On throughput: eight candidates of one class produced roughly six things a reviewer must decide.
That ratio, not the generation count, is what scales to the full v1 set.

## 5. The review tool

`tools/review/` is the gate §4 calls mandatory, built as a sibling to `tools/audition/` and
deliberately a different shape. Takes are auditioned one at a time because two cannot be heard at
once; sprites are shown **all at once**, because this pilot is the evidence that a candidate
reviewed alone passes and the same candidate reviewed beside seven others does not.

It takes a folder of candidates, groups them into classes, and shows every candidate of a class as
one row of eight rotations, south first. Keyboard: `1`–`9` choose, up/down move, `x` un-choose,
`n`/`p` change class. It exports `art-selections.json` — one chosen candidate per class, since the
reviewer's unit of work is a class, not a sprite.

Three decisions in it are worth stating, because each came from the pilot:

- **A partial candidate is shown as partial, never filtered out.** PixelLab documents rate-limited
  calls landing five of eight directions. A reviewer who approves one without being told has
  approved an asset the client cannot draw from every angle, so missing rotations render as marked
  gaps and the row names them.
- **Gaps hold their column.** A row that closed up around a missing sprite would put one candidate's
  east view under its neighbour's north — destroying exactly the comparison the grid exists to make.
- **The page is dark and scales nearest-neighbour.** Sprites are reviewed against the ground they
  will be drawn on, and a smoothed sprite is a blurred version of the asset rather than the asset.

Grouping logic lives in `packages/content/src/art-selection.ts` with a unit suite, following the
audition tool's precedent: the code that runs in the page is the code the test suite exercises, not
a second copy of it.

## 6. What a person has to decide before round two

The pilot deliberately stops here. These are for the owner, not for the generator:

1. **Standard or v3.** Different looks, both defensible. Everything downstream inherits it.
2. **Species by proportions** — which preset or custom values map to each of the six species. Six
   answers, and they have to be distinguishable from one another at 64px, not merely different.
3. **Whether the maroon-scholar palette is the direction at all**, given that §2 asks for the
   opposite and the existing marketing art (`assets/marketing/`) already establishes a darker, more
   desaturated ground with fire as the only saturated element.
4. **Props as overlays or as authored sprites**, per the grimoire result.
5. **A declared canvas box** for character sprites, and the correction to §2's "64×64."

## 7. Cross-reference: the hue allocation is a contract

Raised by the UI prototyping work (the findings doc consolidated on its branch; not yet on this
one) and recorded here because it constrains generation rather than the client: the proposal is that **cyan denotes the god
— potential, affordance, the moment of touch — and never becomes one of the fourteen form hues**,
with `aquam` the obvious collision. `aquam` is outside the v1 subset, so nothing is broken today,
which is precisely why it is cheap to settle before the form palettes in §4 are authored and
expensive afterwards. §2's "each of the fourteen forms owns one signature hue and never lends it to
another" is the same kind of claim, and forced palettes are how either is enforced.

Not settled here — flagged so that forced-palette work does not quietly allocate cyan first.

## 8. Status against the plan

This satisfies §5's "≤ 0.10.0: style bible pilot only." It does **not** produce a style bible: §4
requires the reference image to be "generated first, reviewed by a human, then frozen," and the
review has not happened. No asset here is a candidate for freezing, and none should be committed to
`assets/` until it is chosen.

Candidates, manifests and the contact sheet are under `assets/candidates/style-bible/`, which is
gitignored — the same posture the audio pipeline takes, where only selected takes are committed.
