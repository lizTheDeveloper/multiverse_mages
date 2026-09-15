# World Sprite Atlas Implementation Plan

> **For Hermes:** Execute this plan task-by-task with screenshot review after every visual slice. Use strict TDD for geometry and state selection; generated-art evaluation is visual verification.

**Goal:** Replace the remaining hand-drawn campus and physically inconsistent placements with a coherent civilization-scale atlas built from generated and authored sprites, while keeping every visible simulation claim truthful.

**Architecture:** `ui/app/world-atlas-a.js` owns a fixed 704×862 atlas coordinate system and a deterministic placement registry. Static geography defines water, land, roads, bridges, label reserves, and landmark sockets. Generated/authored sprites are loaded as assets and placed only through validated sockets; live state decides visibility, counts, intensity, and labels. `ui/app/index.html` adapts the current frame into the atlas model and renders stable species cohorts without drawing a campus.

**Tech Stack:** Browser Canvas 2D, ES modules, PNG RGBA sprites, Scenario/Flux generation, Pillow for alpha cleanup and palette normalization, Node/Vitest, Playwright screenshots.

---

## Locked design decisions

1. **No hand-drawn campus.** The Academy is always an authored/generated sprite. Canvas may draw a ground shadow, selection ring, ward, and text plaque around it, but not campus architecture.
2. **World first.** Economy remains detailed in the right rail. The atlas shows a realm, not a radial flowchart.
3. **Sprites do not choose placement.** Generation supplies isolated art; authored atlas sockets supply position, size, layer, and allowed surface.
4. **No physical impossibilities.** Land sprites and procedural houses may not intersect water. Roads may cross water only through declared bridge corridors.
5. **Magic is stateful.** Known arts may alter atmosphere or add restrained overlays. A known node is never described as actively applied without authoritative runtime attribution.
6. **Scale hierarchy:** Academy 96–120px; major production landmarks 72–96px; towns 44–64px; shrines/secondary structures 42–58px; magic overlays 64–170px at low opacity.
7. **Screenshot gate:** every task ends with a 1200×937 dark screenshot, a light screenshot when palette changes, console check, and a written accept/reject decision.

---

### Task 1: Restore sprite-only Academy rendering

**Objective:** Remove all canvas-drawn Academy architecture and use `ui/app/assets/university.png` or a newly accepted generated Academy sprite.

**Files:**
- Modify: `ui/app/world-atlas-a.js`
- Test: `ui/app/world-atlas.test.js`

**Steps:**
1. Add a failing static/behavior test asserting `drawAcademy` does not call architecture primitives (`fillRect`, roof polygons) and draws an image sprite at the Academy socket.
2. Run the focused test and verify RED.
3. Add `ACADEMY_SPRITE` load handling and a generic `drawSpriteLandmark` helper.
4. Replace `drawAcademy` architecture with sprite, ground shadow, ward-aware ring, and factual `CAP · LIB · GR` plaque.
5. Run focused test, `node --check`, and ESLint.
6. Capture `world-task1-dark.png`; reject if the Academy reads as pasted art or overlaps the river.

**Acceptance:** No campus architecture is drawn by Canvas; Academy footprint is entirely west of the river with 10px bank clearance.

---

### Task 2: Canonical geography and water-safe placement

**Objective:** Make the river and placement constraints one source of truth.

**Files:**
- Modify: `ui/app/world-atlas-a.js`
- Test: `ui/app/world-atlas.test.js`

**Steps:**
1. Write failing tests for `isWaterPoint`, `footprintIntersectsRiver`, and known bad coordinates from the audit.
2. Verify RED using the seven previously submerged distant-house coordinates.
3. Export/test pure geometry helpers or move them to `ui/app/world-atlas-geometry.js` if DOM-free testing requires it.
4. Define canonical `RIVER_LEFT`, `RIVER_RIGHT`, `riverBanksAt(y)`, footprint inflation, and land-socket validation.
5. Reject deterministic house candidates whose complete footprint intersects water; do not reroll later seeds.
6. Validate generated landmark sockets by metadata: `land`, `overlay`, or `water`.
7. Run focused tests and screenshot.

**Acceptance:** Zero procedural houses or land landmarks intersect the river mask; deterministic output is stable across two renders.

---

### Task 3: Rebuild roads and bridges as valid infrastructure

**Objective:** Ensure roads stop at banks and cross only on full-width bridges.

**Files:**
- Modify: `ui/app/world-atlas-a.js`
- Test: `ui/app/world-atlas.test.js`

**Steps:**
1. Write failing tests asserting no road sample lies over water outside a declared bridge corridor.
2. Verify RED against current polylines.
3. Move Academy/road hub to `(270,431)`.
4. Replace roads with audited land segments and one main bridge centered near `(393,443)` sized approximately `122×16`.
5. Remove the floating lower bridge unless a complete southern crossing and paired road are authored.
6. Reduce road widths to 2.5–4px and clip under bridge decks and Academy sprite.
7. Run tests and capture screenshot.

**Acceptance:** Roads touch both bridge approaches, bridge reaches both banks, and no brown route floats longitudinally through water.

---

### Task 4: Correct every major socket and label

**Objective:** Place cohorts, landmarks, and labels in visually and physically coherent reserved zones.

**Files:**
- Modify: `ui/app/index.html`
- Modify: `ui/app/world-atlas-a.js`
- Test: `ui/app/world-atlas.test.js`

**Steps:**
1. Write failing coordinate assertions for Academy, cohorts, scriptorium, ley, and water label.
2. Use fixed species-ID sockets, not insertion order.
3. Place Academy at `(270,431)`; Elf near `(300,280)`; Human near `(270,490)`; Orc near `(180,410)`; keep all cohort seals off water and 48px from Academy center.
4. Move scriptorium east to approximately `(475,518)` and ley west to approximately `(285,556)` unless represented as an intentional water overlay.
5. Move `THE BROADWATER` into the river and reserve its box.
6. Render all geographic labels in a final pass after structures; provide 2–3 fixed alternate anchors per label.
7. Add label collision tests using measured/approximated bounding boxes.
8. Capture screenshot and inspect at 100%.

**Acceptance:** No cohort, structure, or district label overlaps water incorrectly, another label, or the Academy.

---

### Task 5: Establish a sprite asset manifest

**Objective:** Replace ad hoc image loading with explicit asset semantics and validated footprints.

**Files:**
- Create: `ui/app/world-assets.js`
- Modify: `ui/app/world-atlas-a.js`
- Test: `ui/app/world-assets.test.js`

**Steps:**
1. Write a failing manifest-schema test.
2. Define each asset with `src`, `kind`, `allowedSurface`, `anchor`, `displayWidth`, `alphaThreshold`, `groundShadow`, `z`, and optional `stateGate`.
3. Include Academy, town, farm, quarry, scriptorium, shrine, ward, and ley assets.
4. Remove unused generated library loading until a distinct library socket/state requires it.
5. Cache thresholded alpha bounds when images load.
6. Draw common elliptical ground shadows for land assets before sprites.
7. Verify manifest and screenshots.

**Acceptance:** Every sprite has one declared role and placement policy; no duplicate procedural/generated depiction occupies the same socket.

---

### Task 6: Generate missing coherent sprite variants

**Objective:** Fill visual gaps with isolated assets, not generated world compositions.

**Files:**
- Create/replace as accepted: `ui/app/assets/generated/*.png`
- Update: `ASSET-LICENSE.md`
- Update: `ui/app/world-assets.js`

**Generation queue:**
1. Academy-city sprite matching `university.png`, with several colleges but one compact silhouette.
2. Two additional town silhouettes for visual repetition control.
3. Bridge sprite sized for a long river crossing.
4. River port/mill sprite.
5. Forest-industry sprite with sawmill/scriptorium distinction.
6. Quarry sprite that unmistakably reads as excavation, not a temple.
7. Worship plaza/shrine variant.
8. Form-specific subtle overlays: Herbam growth, Terram strata, Aquam channels, Mentem thought-lines, Limen threshold, Vim aura.

**Steps per asset:**
1. Generate 3 seeded candidates on Scenario/Flux.
2. Screenshot/contact-sheet candidates.
3. Reject candidates with text, scenic backgrounds, giant focal architecture, wrong projection, or unclear silhouette.
4. Remove background server-side when possible; otherwise alpha-clean locally.
5. Palette-reduce and pixel-normalize to the existing A4-style vocabulary.
6. Test at actual display size over both themes.
7. Keep only accepted candidates and document provenance/license.

**Acceptance:** Assets remain legible at final size, share projection/palette, and improve the screenshot when placed; otherwise they are deleted.

---

### Task 7: Make known magic visibly transform the realm

**Objective:** Use the 358-node audit to compose regional magic without icon clutter or false application claims.

**Files:**
- Modify: `ui/app/world-atlas-a.js`
- Modify: `ui/app/world-node-visual-audit.json` only if mapping defects are found
- Test: `ui/app/world-atlas.test.js`

**Steps:**
1. Add failing tests that known nodes aggregate by archetype/form and that unknown nodes emit no regional layer.
2. Map dominant known archetypes/forms to restrained sprites/overlays:
   - wards around Academy/settlements
   - Herbam growth in cultivated/forest regions
   - Terram strata at quarry/roads
   - Aquam channel highlights
   - Mentem/knowledge marks around institutions
   - Limen/Passage along threshold/roads
3. Keep generated overlays below labels and cohorts.
4. Encode known state by presence/opacity only; do not encode measured output per spell.
5. Keep active-goal marks as intent and separate from known-state overlays.
6. Capture screenshots at low and high known-node states using fixtures.

**Acceptance:** The realm visibly looks magical even in a still image, but known magic is not mislabeled as active production.

---

### Task 8: Reduce chrome competition in World mode

**Objective:** Give the central world enough visual authority without removing detailed controls.

**Files:**
- Modify: `ui/app/index.html`

**Steps:**
1. Add a World-tab class/data attribute on the app shell.
2. Reduce sidebar section contrast and border frequency only while World is active.
3. Keep enabled controls readable; dim forbidden/inactive rows.
4. Add subtle 10px canvas edge fades between rails and world.
5. Keep exact economy data in the right rail; do not duplicate it over the map.
6. Capture dark/light screenshots.

**Acceptance:** The world is the first focal plane, controls second, and detailed economy third.

---

### Task 9: Visual regression and interaction verification

**Objective:** Prove placement, rendering, and theme behavior remain stable.

**Files:**
- Create: `ui/app/world-atlas.test.js`
- Create/update screenshots under the project’s established screenshot artifact location, not committed unless repository convention requires it.

**Checks:**
1. Geometry unit tests: zero houses/land sprites in water; zero roads over water outside bridges.
2. Manifest tests: all referenced assets exist and every asset has placement semantics.
3. Content test: exactly 358 unique audit node IDs and all compile to a visual archetype.
4. Browser: World tab loads with zero console errors.
5. Browser: dark and light screenshots at `1200×937`.
6. Browser: resize smoke tests at `1024×768` and `1440×1000`.
7. Browser: advance one month and verify animation continues with one RAF chain.
8. Accessibility: provide a textual canvas summary containing civilization totals, institutions, known art groups, and schematic-placement disclaimer.
9. Run `npm run verify` only after focused checks pass.

**Final acceptance checklist:**
- First glance reads as a magical civilization, not a campus or dashboard.
- No houses, cohorts, roads, or land landmarks appear in water.
- Academy is sprite-based and remains the primary institution.
- Roads and bridges form physically coherent crossings.
- Generated assets look intentionally placed and share ground treatment.
- Magic visibly affects the realm while preserving known/applied truth boundaries.
- Labels remain readable and collision-free.
- Dark/light themes preserve hierarchy.
- Syntax, lint, focused tests, full verify, and browser console are clean.
