/*
 * Multiverse Mages — the engagement resolver: another game's battle, fought by rules-raid.
 * Copyright (C) 2026 Ann Kelner
 *
 * This program is free software: you can redistribute it and/or modify it under
 * the terms of the GNU Affero General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option) any
 * later version. See the LICENSE file at the repository root, or
 * <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * A caller (MVEE's `InvasionSystem` first) describes a battle in its own
 * vocabulary; this translates it, builds the two participant worlds, opens a
 * portal between them and runs `rules-raid` to termination. Contract
 * `mages.engagement/1`; the wire half is `engagement-contract.ts`.
 *
 * ## Built the way a headless raid is built, not beside it
 *
 * `raids.ts` already turns two worlds into a raid: `participantOf` reads a
 * world into the shape `openPortal` takes, and `rival-universe.ts` builds the
 * second world with `buildReferenceState`. This does the same with a different
 * stand-in. Each side is a reference universe founded **empty** — no founders,
 * no populace, one academy — and then given exactly what the request names:
 *
 * - **Laws.** The universe's axis masks are zeroed and each enabled cell gets a
 *   dispensation edict, so `captureRuleset` yields a ruleset permitting those
 *   cells and nothing else. Arbitration is therefore the engine's own: the host
 *   ruleset is captured at portal open and every attacker cast is checked
 *   against it by `rules-raid`'s one `permits()` call site.
 * - **Mages.** Real `MAGE` rows (`createMage`), roled `raider` on the attacking
 *   side and `warden` on the host, each holding the nodes of her paradigm's
 *   cells at full mastery up to a tier her strength buys. They deploy through
 *   `deployRaid` like any mage, legal-node mask and all.
 * - **Detachments.** Spawned with `spawnCombatant` after `deployRaid`, one
 *   per slot the side has left, carrying the hit points and damage the
 *   translation's ratios give. This is the one place the resolver does not go
 *   through `deployRaid`, and the reason is arithmetic rather than taste:
 *   `deployRaid` fields soldier cohorts at the content's single detachment
 *   size, hit points and damage, and a request carries a strength per force.
 *   Every other step — position, key, ordinal — is the engine's.
 *
 * ## What is pure
 *
 * Everything below `resolveEngagement` is a function of the request and the
 * loaded content: no clock, no `Math.random`, no I/O. Content and the
 * translation are loaded once, by {@link engagementEnvironment}, before any
 * request is served. Every random draw comes from seeds derived from the
 * request's own `seed` by SHA-256 (`derivedSeed`), and the raid draws only from
 * its own `RngSource`.
 *
 * Nothing is written back. `applyRaidOutcome` exists to land a raid's
 * consequences in two live universes; these two worlds are built for one call
 * and discarded, and the consequences the caller needs are the casualty counts
 * read off the outcome.
 *
 * ## Who won
 *
 * `rules-raid` decides one thing — whether the attacker took enough objective
 * value — and calls every other ending a defender victory, because a raid on a
 * universe that holds is a raid lost. The contract has three answers, and maps
 * them so:
 *
 * - **`attacker`**: the engine's own attacker victory, or the host had no
 *   combatant left standing at the end — a field the attacker cleared is a
 *   field she holds, whether or not she reached the objectives before the
 *   portal closed.
 * - **`host`**: every attacker left the field — killed or withdrawn — without
 *   the threshold, with a defender still standing.
 * - **`none`**: the portal collapsed (or the ceiling was reached) with both
 *   sides still on the field and the threshold unmet. The contract's own
 *   example of "neither side's victory condition met".
 */

import type { ContentId, SpeciesRecord, TranslatedKind, TranslationRecord } from '@mm/content';
import { loadTranslation, translatedKindOf } from '@mm/content';
import { KnowledgeSubsystem, MASTERY_MAX, MagicGrid } from '@mm/rules-magic';
import type { Raid, RaidParticipant, RaidTuning } from '@mm/rules-raid';
import {
  ATTACKER,
  COMBAT_SOURCE,
  DEFENDER,
  EngagementCeilingReached,
  RAID_END_REASON,
  closePortal,
  deployRaid,
  deploymentPosition,
  isAlive,
  openPortal,
  readRaidTuning,
  runRaid,
  sideHasRoom,
  spawnCombatant,
} from '@mm/rules-raid';
import { createMage } from '@mm/rules-world';
import type { EntityHandle, SimState, StepContext, WorldSchema } from '@mm/sim-core';
import { rngFromRootSeed } from '@mm/sim-core';
import type { Handle, RaidSideValue } from '@mm/state';
import {
  COMBATANT_SOURCE_KIND,
  EDICT,
  EDICT_KIND,
  LOCATION_KIND,
  MAGE,
  MAGE_ROLE,
  OBJECTIVE_STATUS,
  UNIVERSE,
  UNIVERSITY,
  attachRecord,
  collectRecords,
  componentOf,
  defineWorldStateSchema,
  findUniverse,
} from '@mm/state';

import type {
  EngagementCasualty,
  EngagementForce,
  EngagementRefusal,
  EngagementRequest,
  EngagementResponse,
  EngagementSide,
  EngagementSideName,
  EngagementUntranslated,
} from './engagement-contract.js';
import {
  ENGAGEMENT_CONTRACT,
  canonicalJson,
  derivedSeed,
  engagementInputHash,
  parseEngagementRequest,
  sealEngagementResponse,
  sha256Hex,
} from './engagement-contract.js';
import { SCENARIO_BUILD_VERSION } from './executor.js';
import { participantOf } from './raids.js';
import type { ReferenceContent, ReferenceOptions } from './reference-universe.js';
import { buildReferenceState, referenceContent } from './reference-universe.js';

/** The prefix a response names its translation under. */
export const TRANSLATION_NAMESPACE = 'mages.translation:';

/**
 * A reference universe with nobody in it.
 *
 * The rival's pinned options (`rival-universe.ts`), with the three that put
 * people in a universe — founders, populace, founding grants — at zero, so that
 * everything that fights was put there by the request.
 */
const EMPTY_UNIVERSE: ReferenceOptions = Object.freeze({
  cohortSize: 0,
  foundingMages: 0,
  foundingNodes: 0,
  foundingSpeciesMask: 0,
  foundingPortalMagic: 0,
  foundingUniversities: 1,
  academySiteKind: 0,
  openingTechniqueCount: 0,
  openingFormCount: 0,
  openingSquareSeeded: 0,
});

/** One node a paradigm grants, with the tier that decides who may hold it. */
interface GrantableNode {
  readonly nodeId: ContentId;
  readonly tier: number;
}

/** Everything a request is resolved against. Built once per process. */
export interface EngagementEnvironment {
  readonly content: ReferenceContent;
  readonly translation: TranslationRecord;
  /** SHA-256 of the translation's canonical JSON. */
  readonly translationHash: string;
  /** `mages.translation:<id>@<translationHash>`, as each response names it. */
  readonly translationName: string;
  /** `resolver.version` in every response: the Mages release this build is. */
  readonly resolverVersion: string;
  readonly grid: MagicGrid;
  readonly tuning: RaidTuning;
  readonly schema: WorldSchema;
  /** Interned cell id, by `cell.json` id. */
  readonly cellIds: ReadonlyMap<string, number>;
  /** Nodes each translated paradigm grants, shallowest first then by id. */
  readonly paradigmNodes: ReadonlyMap<string, readonly GrantableNode[]>;
  /** Interned species id and record, by `species.json` id. */
  readonly species: ReadonlyMap<string, { readonly id: ContentId; readonly record: SpeciesRecord }>;
}

/**
 * Loads content and the translation, validates both, and indexes them.
 *
 * The only I/O the resolver does, and it happens before the first request.
 */
export function engagementEnvironment(content: ReferenceContent = referenceContent()): EngagementEnvironment {
  const registry = content.registry;
  const translation = loadTranslation('mvee-to-mages-1', registry);
  const translationHash = sha256Hex(canonicalJson(translation));

  const cellIds = new Map<string, number>(registry.cells.map((entry) => [entry.record.id, entry.contentId]));
  const nodesByCell = new Map<string, GrantableNode[]>();
  for (const entry of registry.nodes) {
    const list = nodesByCell.get(entry.record.cell) ?? [];
    list.push({ nodeId: entry.contentId, tier: entry.record.tier });
    nodesByCell.set(entry.record.cell, list);
  }
  const paradigmNodes = new Map<string, readonly GrantableNode[]>();
  for (const [paradigm, entry] of Object.entries(translation.paradigms)) {
    const nodes = entry.cells.flatMap((cell) => nodesByCell.get(cell) ?? []);
    nodes.sort((a, b) => a.tier - b.tier || a.nodeId - b.nodeId);
    paradigmNodes.set(paradigm, Object.freeze(nodes));
  }
  const species = new Map(
    registry.species.map((entry) => [entry.record.id, { id: entry.contentId, record: entry.record }] as const),
  );

  return {
    content,
    translation,
    translationHash,
    translationName: `${TRANSLATION_NAMESPACE}${translation.id}@${translationHash}`,
    resolverVersion: SCENARIO_BUILD_VERSION,
    grid: MagicGrid.from(registry),
    tuning: readRaidTuning(registry),
    // A participant world is never stepped, so it carries no systems: the
    // schema is only the component layout every world shares.
    schema: defineWorldStateSchema([]),
    cellIds,
    paradigmNodes,
    species,
  };
}

/** What the arbiter and the combat ledger saw. For tests and operators; never on the wire. */
export interface EngagementDiagnostics {
  /** Nodes the host's ruleset masked out of fielded mages' hands, `[attacker, defender]`. */
  readonly maskedByHost: readonly [number, number];
  /** `permits()` refusals at the cast choke point. A tripwire: should read zero. */
  readonly forbiddenCastsBlocked: number;
  /** Hit points removed by magic (`direct-damage` and `area-denial`), by the side that cast it. */
  readonly magicHpRemoved: readonly [number, number];
  /** Combatants each side put on the field, `[attacker, defender]`. */
  readonly fielded: readonly [number, number];
}

export type EngagementResult =
  | { readonly status: 200; readonly response: EngagementResponse; readonly diagnostics: EngagementDiagnostics }
  | { readonly status: 400 | 422; readonly refusal: EngagementRefusal };

/** A status and the exact bytes to send, for a transport that knows nothing else. */
export interface EngagementReply {
  readonly status: 200 | 400 | 422;
  readonly body: string;
}

/**
 * Parses, validates, translates and resolves one request body.
 *
 * The body of a 200 is the response's canonical JSON, so the same request
 * bytes give the same response bytes, not merely an equal object.
 */
export function handleEngagement(environment: EngagementEnvironment, text: string): EngagementReply {
  const parsed = parseEngagementRequest(text);
  if (!parsed.ok) return refusalReply(parsed.refusal);
  const result = resolveEngagement(environment, parsed.request);
  if (result.status !== 200) return refusalReply(result.refusal);
  return { status: 200, body: canonicalJson(result.response) };
}

function refusalReply(refusal: EngagementRefusal): EngagementReply {
  return { status: refusal.status, body: canonicalJson({ error: refusal.error, field: refusal.field }) };
}

// ---------------------------------------------------------------------------
// Translation
// ---------------------------------------------------------------------------

interface TranslatedForce {
  readonly index: number;
  readonly force: EngagementForce;
  readonly kind: TranslatedKind;
  readonly species: { readonly id: ContentId; readonly record: SpeciesRecord };
}

interface TranslatedSide {
  readonly name: EngagementSideName;
  readonly side: EngagementSide;
  /** Interned cell ids the side's laws enable, ascending, deduplicated. */
  readonly cells: readonly number[];
  readonly forces: readonly TranslatedForce[];
}

// No parameter property: `scenario`'s sources also run under Node's type
// stripping (the sweep worker fixture), which admits erasable syntax only.
class Untranslatable extends Error {
  readonly refusal: EngagementRefusal;

  constructor(refusal: EngagementRefusal) {
    super(refusal.error);
    this.refusal = refusal;
  }
}

function untranslatable(field: string, error: string): never {
  throw new Untranslatable({ status: 422, error, field });
}

function translateSide(
  environment: EngagementEnvironment,
  name: EngagementSideName,
  side: EngagementSide,
  notes: EngagementUntranslated[],
): TranslatedSide {
  const { translation } = environment;
  const path = `$.${name}`;
  const cells = new Set<number>();
  side.laws.paradigms.forEach((paradigm, index) => {
    const entry = Object.hasOwn(translation.paradigms, paradigm) ? translation.paradigms[paradigm] : undefined;
    if (entry === undefined) {
      untranslatable(`${path}.laws.paradigms[${String(index)}]`, `paradigm "${paradigm}" is not in ${translation.id}`);
    }
    for (const cell of entry.cells) {
      const cellId = environment.cellIds.get(cell);
      // `loadTranslation` refused any cell the registry lacks, so this is an
      // environment built from a different registry than its translation.
      if (cellId === undefined) throw new Error(`translation cell "${cell}" is not interned`);
      cells.add(cellId);
    }
  });

  const forces = side.forces.map((force, index): TranslatedForce => {
    const where = `${path}.forces[${String(index)}]`;
    const kind = translatedKindOf(translation, force.kind);
    if (kind === undefined) untranslatable(`${where}.kind`, `kind "${force.kind}" is not in ${translation.id}`);
    if (kind.source === 'mage' && force.paradigm === undefined) {
      untranslatable(`${where}.paradigm`, `kind "${force.kind}" uses magic and needs a paradigm`);
    }
    if (kind.source !== 'mage' && force.paradigm !== undefined) {
      untranslatable(`${where}.paradigm`, `kind "${force.kind}" uses no magic and cannot carry a paradigm`);
    }
    return { index, force, kind, species: speciesFor(environment, force, `${where}.species`, name, index, notes) };
  });

  return { name, side, cells: [...cells].sort((a, b) => a - b), forces };
}

function speciesFor(
  environment: EngagementEnvironment,
  force: EngagementForce,
  field: string,
  side: EngagementSideName,
  index: number,
  notes: EngagementUntranslated[],
): { readonly id: ContentId; readonly record: SpeciesRecord } {
  const { translation } = environment;
  const mapped = Object.hasOwn(translation.species.map, force.species)
    ? translation.species.map[force.species]
    : undefined;
  let target = mapped;
  if (target === undefined) {
    const policy = translation.species.unknown;
    if (policy.policy === 'refuse') {
      untranslatable(field, `species "${force.species}" is not in ${translation.id}`);
    }
    target = policy.species;
    notes.push({ side, index, why: `species "${force.species}" not in translation: fought as ${target}` });
  }
  const found = environment.species.get(target);
  if (found === undefined) throw new Error(`translation species "${target}" is not interned`);
  return found;
}

// ---------------------------------------------------------------------------
// Building the two worlds
// ---------------------------------------------------------------------------

/** One built side: its world, and which world handles stand for which force. */
interface BuiltSide {
  readonly translated: TranslatedSide;
  readonly world: SimState;
  /** Mage handles, by force index. Empty for a detachment force. */
  readonly mages: readonly (readonly EntityHandle[])[];
  /** The handle a detachment force's combatants name as their source, or `0`. */
  readonly detachmentSource: readonly EntityHandle[];
}

function buildSide(
  environment: EngagementEnvironment,
  translated: TranslatedSide,
  runSeed: number,
  role: number,
): BuiltSide {
  const { content, tuning } = environment;
  const world = buildReferenceState({ runSeed, options: EMPTY_UNIVERSE, content, schema: environment.schema });

  // The laws: no axis, and one dispensation per enabled cell. `permits()` reads
  // a dispensation before the axes, so this is exactly the enabled set.
  const universe = findUniverse(world);
  const universes = componentOf(world, UNIVERSE);
  universes.set(universe, 'permittedTechniques', 0);
  universes.set(universe, 'permittedForms', 0);
  for (const cellId of translated.cells) {
    attachRecord(world, EDICT, world.entities.create(), { cellId, kind: EDICT_KIND.dispensation });
  }

  const academy = (collectRecords(world, UNIVERSITY)
    .map(({ handle }) => handle)
    .sort((a, b) => a - b)[0] ?? 0) as EntityHandle;
  const source = rngFromRootSeed(runSeed);
  // Tick 1, not the builder's founding tick 0: the builder has already drawn
  // there, and a mage rolled from the same cursor as a founder would be a copy.
  const rng: StepContext['rng'] = {
    rootSeed: runSeed,
    stream: (subsystemId: number) => source.stream(subsystemId, 1),
    actorStream: (subsystemId: number, actorKey: number) => source.actorStream(subsystemId, 1, actorKey),
  };
  const knowledge = new KnowledgeSubsystem(world, content.deps.catalog.nodeCount);

  const mages: EntityHandle[][] = [];
  const detachmentSource: EntityHandle[] = [];
  // Mages built so far per grant. Mages holding the same nodes rank equal on
  // depth, so the side's selection takes them by ascending handle: a force's
  // mages past the side cap within its grant could never fight. Building them
  // anyway made a 64-force request build 64 sides' worth of mages, and
  // selection's per-mage pass over every instance made that quadratic.
  const builtByGrant = new Map<string, number>();
  for (const entry of translated.forces) {
    const handles: EntityHandle[] = [];
    if (entry.kind.source === 'mage') {
      const grant = grantFor(environment, entry.force, entry.kind.strengthPerTier);
      const grantKey = grant.map((node) => node.nodeId).join(',');
      const already = builtByGrant.get(grantKey) ?? 0;
      const built = Math.min(entry.force.count, tuning.maxCombatantsPerSide - already);
      builtByGrant.set(grantKey, already + built);
      for (let n = 0; n < built; n += 1) {
        const mage = world.entities.create();
        const record = createMage(
          rng,
          mage,
          entry.species.record,
          entry.species.id,
          -entry.species.record.maturityMonths,
          academy,
        );
        attachRecord(world, MAGE, mage, { ...record, roleId: role });
        for (const node of grant) {
          knowledge.createInstance({
            nodeId: node.nodeId,
            locationKind: LOCATION_KIND.mind,
            locationId: mage,
            acquiredTick: 0,
            mastery: MASTERY_MAX,
          });
        }
        handles.push(mage);
      }
      // The handles the unbuilt mages would have taken, still taken: a mage's
      // birth draws are keyed by its handle, so every later mage keeps its own.
      const unbuilt = Math.min(entry.force.count, tuning.maxCombatantsPerSide) - built;
      for (let n = 0; n < unbuilt; n += 1) world.entities.create();
      detachmentSource.push(0 as EntityHandle);
    } else {
      // A bare handle: what the force's detachments name as their source, so
      // their losses can be counted back to it. It carries no component — no
      // cohort row for `deployRaid` to field a second time.
      detachmentSource.push(world.entities.create());
    }
    mages.push(handles);
  }
  return { translated, world, mages, detachmentSource };
}

/** Nodes of a paradigm a mage of this strength holds: every one up to her tier. */
function grantFor(environment: EngagementEnvironment, force: EngagementForce, strengthPerTier: number): readonly GrantableNode[] {
  const nodes = environment.paradigmNodes.get(force.paradigm ?? '') ?? [];
  const tier = Math.min(environment.translation.limits.maxTier, 1 + Math.floor(force.strength / strengthPerTier));
  return nodes.filter((node) => node.tier <= tier);
}

/**
 * Detachment slots per force, after the side's mages.
 *
 * One each in force order while slots last, then the rest one at a time to the
 * force furthest below what it asked for, ties to the lower index. A rule, not
 * an iteration order, and integer throughout.
 */
function allocateSlots(wanted: readonly number[], free: number): number[] {
  const given = wanted.map(() => 0);
  let left = free;
  for (let index = 0; index < wanted.length && left > 0; index += 1) {
    if ((wanted[index] ?? 0) > 0) {
      given[index] = 1;
      left -= 1;
    }
  }
  while (left > 0) {
    let best = -1;
    let bestShort = 0;
    for (let index = 0; index < wanted.length; index += 1) {
      const short = (wanted[index] ?? 0) - (given[index] ?? 0);
      if (short > bestShort) {
        best = index;
        bestShort = short;
      }
    }
    if (best < 0) break;
    given[best] = (given[best] ?? 0) + 1;
    left -= 1;
  }
  return given;
}

/** `value × numerator / denominator`, floored, then held inside `[floor, ceiling]`. */
function scaled(value: number, numerator: number, denominator: number, floor: number, ceiling: number): number {
  // BigInt because units × strength × numerator reaches 10^4 × 10^6 × 2^20,
  // past 2^53. The result is clamped before it becomes a number again.
  const exact = (BigInt(value) * BigInt(numerator)) / BigInt(denominator);
  if (exact > BigInt(ceiling)) return ceiling;
  const result = Number(exact);
  return result < floor ? floor : result;
}

function deployDetachments(
  raid: Raid,
  environment: EngagementEnvironment,
  built: BuiltSide,
  side: RaidSideValue,
  notes: EngagementUntranslated[],
): void {
  const roster = raid.rosters[side];
  const { tuning, translation } = environment;
  const forces = built.translated.forces;
  const wanted = forces.map((entry) =>
    entry.kind.source === 'detachment' ? Math.ceil(entry.force.count / entry.kind.unitsPerDetachment) : 0,
  );
  const slots = allocateSlots(wanted, tuning.maxCombatantsPerSide - roster.briefs.length);

  for (const entry of forces) {
    const kind = entry.kind;
    if (kind.source !== 'detachment') continue;
    const given = slots[entry.index] ?? 0;
    if (given === 0) {
      notes.push({ side: built.translated.name, index: entry.index, why: 'not fielded: side combatant cap reached' });
      continue;
    }
    let saturated = false;
    const base = Math.floor(entry.force.count / given);
    const extra = entry.force.count % given;
    for (let ordinal = 0; ordinal < given; ordinal += 1) {
      if (!sideHasRoom(roster, tuning)) break;
      const units = base + (ordinal < extra ? 1 : 0);
      const weight = units * entry.force.strength;
      const hp = scaled(weight, kind.health.numerator, kind.health.denominator, 1, translation.limits.maxDetachmentHealth);
      const damage = scaled(weight, kind.damage.numerator, kind.damage.denominator, 0, translation.limits.maxDetachmentDamage);
      if (hp === translation.limits.maxDetachmentHealth || damage === translation.limits.maxDetachmentDamage) {
        saturated = true;
      }
      spawnCombatant(raid.engagement.entities, roster, {
        side,
        sourceKind: COMBATANT_SOURCE_KIND.soldierDetachment,
        sourceId: built.detachmentSource[entry.index] as Handle,
        position: deploymentPosition(raid, side, roster.nextSpawnOrdinal),
        hp,
        vigor: 0,
        concealment: 0,
        intrinsicDamage: damage,
        intrinsicRange: tuning.detachmentRange,
        detachmentStrength: units,
      });
    }
    if (saturated) {
      notes.push({
        side: built.translated.name,
        index: entry.index,
        why: 'strength saturated at the translation limit: hit points or damage capped',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// The engagement
// ---------------------------------------------------------------------------

/**
 * Resolves one well-formed request. A 422 when the translation cannot carry it.
 *
 * @throws Error only for an internal fault — a 5xx. Never for anything the
 * request could have done differently.
 */
export function resolveEngagement(environment: EngagementEnvironment, request: EngagementRequest): EngagementResult {
  const { translation } = environment;
  const notes: EngagementUntranslated[] = [];

  let host: TranslatedSide;
  let attacker: TranslatedSide;
  try {
    if (request.translation !== translation.id) {
      untranslatable('$.translation', `translation "${request.translation}" is not served here; ${translation.id} is`);
    }
    host = translateSide(environment, 'host', request.host, notes);
    attacker = translateSide(environment, 'attacker', request.attacker, notes);
    const hostLaws = new Set(request.host.laws.paradigms);
    for (const entry of attacker.forces) {
      const paradigm = entry.force.paradigm;
      if (paradigm === undefined || hostLaws.has(paradigm)) continue;
      if (translation.foreignMagic === 'refuse') {
        untranslatable(
          `$.attacker.forces[${String(entry.index)}].paradigm`,
          `paradigm "${paradigm}" is not in the host's laws, and ${translation.id} refuses foreign magic`,
        );
      }
      notes.push({ side: 'attacker', index: entry.index, why: 'paradigm not in host laws: cast nothing' });
    }
  } catch (error) {
    if (error instanceof Untranslatable) return { status: 422, refusal: error.refusal };
    throw error;
  }

  const hostBuilt = buildSide(environment, host, derivedSeed(request.seed, 'host-world'), MAGE_ROLE.warden);
  const attackerBuilt = buildSide(environment, attacker, derivedSeed(request.seed, 'attacker-world'), MAGE_ROLE.raider);
  const attackerParticipant = participant(environment, attackerBuilt);
  const hostParticipant = participant(environment, hostBuilt);

  const raid = openPortal({
    attacker: attackerParticipant,
    host: hostParticipant,
    registry: environment.content.registry,
    grid: environment.grid,
    combat: environment.content.deps.combat,
    tuning: environment.tuning,
    raidSeed: derivedSeed(request.seed, 'raid'),
  });
  deployRaid(raid);
  deployDetachments(raid, environment, attackerBuilt, ATTACKER, notes);
  deployDetachments(raid, environment, hostBuilt, DEFENDER, notes);
  noteUnfieldedMages(raid, attackerBuilt, ATTACKER, notes);
  noteUnfieldedMages(raid, hostBuilt, DEFENDER, notes);

  try {
    runRaid(raid);
  } catch (error) {
    // The ceiling is an invariant violation inside rules-raid, not an outcome:
    // a resolver that reported it as one would be answering with a broken engine.
    if (error instanceof EngagementCeilingReached) {
      throw new Error(`engagement ${request.engagementId} reached the engagement ceiling: ${error.message}`);
    }
    throw error;
  }
  const outcome = raid.outcome;
  if (outcome === undefined) throw new Error('rules-raid resolved without an outcome record');

  const diagnostics = diagnosticsOf(raid);
  closePortal(raid);

  const casualties = {
    attacker: casualtiesOf(attackerBuilt, ATTACKER, outcome),
    host: casualtiesOf(hostBuilt, DEFENDER, outcome),
  };
  const taken = outcome.objectives.filter((objective) => objective.status !== OBJECTIVE_STATUS.held).length;

  notes.sort(
    (a, b) => (a.side < b.side ? -1 : a.side > b.side ? 1 : 0) || a.index - b.index || (a.why < b.why ? -1 : a.why > b.why ? 1 : 0),
  );

  const response = sealEngagementResponse({
    contract: ENGAGEMENT_CONTRACT,
    engagementId: request.engagementId,
    translation: environment.translationName,
    resolver: { version: environment.resolverVersion, content: environment.content.registry.contentRevision },
    inputHash: engagementInputHash(request),
    victor: victorOf(raid, outcome.victor),
    reason: reasonName(outcome.reason),
    ticks: outcome.resolutionTick,
    casualties,
    objectives: { taken, total: outcome.objectives.length },
    untranslated: notes,
  });
  return { status: 200, response, diagnostics };
}

function participant(environment: EngagementEnvironment, built: BuiltSide): RaidParticipant {
  const found = participantOf(built.world, environment.content);
  if (found === undefined) throw new Error('a freshly built participant world has no living universe');
  return found;
}

function noteUnfieldedMages(raid: Raid, built: BuiltSide, side: RaidSideValue, notes: EngagementUntranslated[]): void {
  const fielded = new Set<number>();
  for (const brief of raid.rosters[side].briefs) {
    if (brief.sourceKind === COMBATANT_SOURCE_KIND.mage) fielded.add(brief.sourceId);
  }
  for (const entry of built.translated.forces) {
    if (entry.kind.source !== 'mage') continue;
    let count = 0;
    for (const mage of built.mages[entry.index] ?? []) if (fielded.has(mage)) count += 1;
    if (count < entry.force.count) {
      notes.push({
        side: built.translated.name,
        index: entry.index,
        why: `fielded ${String(count)} of ${String(entry.force.count)}: side combatant cap`,
      });
    }
  }
}

function casualtiesOf(
  built: BuiltSide,
  side: RaidSideValue,
  outcome: NonNullable<Raid['outcome']>,
): EngagementCasualty[] {
  const lostMages = new Set<number>();
  for (const casualty of outcome.casualties) if (casualty.side === side) lostMages.add(casualty.mageId);
  const lostBySource = new Map<number, number>();
  for (const loss of outcome.cohortLosses) {
    if (loss.side !== side) continue;
    lostBySource.set(loss.cohortId, (lostBySource.get(loss.cohortId) ?? 0) + loss.count);
  }
  return built.translated.forces.map((entry) => {
    let lost = 0;
    if (entry.kind.source === 'mage') {
      for (const mage of built.mages[entry.index] ?? []) if (lostMages.has(mage)) lost += 1;
    } else {
      lost = lostBySource.get(built.detachmentSource[entry.index] ?? 0) ?? 0;
    }
    return { index: entry.index, lost: Math.min(lost, entry.force.count) };
  });
}

function victorOf(raid: Raid, engineVictor: number): 'attacker' | 'host' | 'none' {
  if (engineVictor === ATTACKER) return 'attacker';
  let attackersOnField = 0;
  let defendersStanding = 0;
  for (const brief of raid.rosters[ATTACKER].briefs) {
    if (!brief.withdrawn && isAlive(raid, brief)) attackersOnField += 1;
  }
  for (const brief of raid.rosters[DEFENDER].briefs) if (isAlive(raid, brief)) defendersStanding += 1;
  if (defendersStanding === 0) return 'attacker';
  if (attackersOnField === 0) return 'host';
  return 'none';
}

function reasonName(reason: number): string {
  for (const [name, value] of Object.entries(RAID_END_REASON)) if (value === reason) return name;
  throw new Error(`rules-raid ended a raid for reason ${String(reason)}, which RAID_END_REASON does not name`);
}

function diagnosticsOf(raid: Raid): EngagementDiagnostics {
  const outcome = raid.outcome;
  const magic: [number, number] = [0, 0];
  for (const [source, bySide] of outcome?.actionEconomy.hpRemoved ?? []) {
    if (source !== COMBAT_SOURCE.directDamage && source !== COMBAT_SOURCE.areaDenial) continue;
    magic[0] += bySide[0];
    magic[1] += bySide[1];
  }
  return {
    maskedByHost: [raid.arbiter.maskedByHost(ATTACKER), raid.arbiter.maskedByHost(DEFENDER)],
    forbiddenCastsBlocked: raid.arbiter.forbiddenCastsBlocked,
    magicHpRemoved: magic,
    fielded: [raid.rosters[ATTACKER].briefs.length, raid.rosters[DEFENDER].briefs.length],
  };
}
