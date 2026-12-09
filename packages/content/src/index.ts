/*
 * Multiverse Mages — content package public surface.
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
 * `@mm/content` — the game's content substrate: the 5 × 14 grid, the v1 node
 * graphs, the six species, the three traditions, the effect primitive registry,
 * and the loader that validates and interns them.
 *
 * The package declares no runtime dependencies. Everything the loader needs —
 * JSON Schema interpretation, interning, hashing — is in this directory,
 * because content validation must be available wherever the simulation runs.
 */

export type {
  ContentDiagnostic,
  ContentDiagnosticCode,
} from './diagnostics.js';
export { ContentValidationError, formatDiagnostic, sortDiagnostics } from './diagnostics.js';

export type { HookParamProblem, HookPoint } from './hooks.js';
export { HOOK_KINDS, HOOK_POINTS, checkHookParams, hookPointOwning, permittedKinds } from './hooks.js';

export {
  CELL_COUNT,
  FORM_COUNT,
  TECHNIQUE_COUNT,
  cellAxes,
  internCell,
  internFromBit,
  internSorted,
} from './intern.js';

export type { ValidationResult } from './load.js';
export {
  MAX_CONTENT_NODES,
  REQUIRED_V1_CELL,
  V1_CELL_COUNT,
  V1_FORM_COUNT,
  V1_REDISCOVERY_AUTHORING_FLOOR,
  WORST_REDISCOVERY_AFFINITY,
  V1_TECHNIQUE_COUNT,
  contentSchemas,
  loadContent,
  permitsNegativeMagnitude,
  validateContent,
} from './load.js';

export type { RevisionEntry } from './revision.js';
export { CONTENT_REVISION_ALGORITHM, computeContentRevision, hash128, revisionPreimage } from './revision.js';

export { CompiledSchema, SchemaCompileError, canonicalJson } from './json-schema.js';

export type { ContentFileName, ContentSource } from './source.js';
export {
  CONTENT_FILES,
  directorySource,
  memorySource,
  shippedContentSource,
  shippedDataDirectory,
  shippedSchemaDirectory,
} from './source.js';

export type { CliOutput } from './cli.js';
export { runValidation } from './cli.js';

export {
  AUDIO_FILES,
  audioSchemas,
  validateAudioContent,
  loadAudioContent,
  shippedAudioDirectory,
  shippedAudioSchemaDirectory,
  audioSelect,
} from './audio.js';
export type { AudioFileName, AudioValidationResult } from './audio.js';
export type {
  AudioCueRecord,
  AudioCueKind,
  AudioProduction,
  AudioBand,
  AudioGridPosition,
  VoiceLineRecord,
  VoiceLineTier,
  VoiceLineBankRecord,
} from './audio-types.js';

export type { GenerationRequest } from './audio-generation.js';
export { planRequests, redact } from './audio-generation.js';

export type { SelectionCoverage, SelectionPass, Selections } from './audio-selection-merge.js';
export { assetIdOf, mergeSelections, selectionCoverage } from './audio-selection-merge.js';

export { runAudioValidation } from './audio-cli.js';

export {
  GOD_ACTION_ID_MAX,
  REQUIRED_GOD_CONSTANTS,
  checkGodConstants,
  checkGodCosts,
} from './god.js';

export type { AutonomyRoleName } from './autonomy.js';
export {
  AUTONOMY_ROLE_IDS,
  REQUIRED_AUTONOMY_WEIGHTS,
  checkAutonomyWeights,
  isRoleAppeal,
} from './autonomy.js';

export {
  MAX_ENGAGEMENT_TICKS,
  REQUIRED_RAID_CONSTANTS,
  checkRaidConstants,
  engagementTickBound,
} from './raid.js';

export * from './types.js';

export type { CharacterAsset, CharacterRecord } from './character-types.js';
export {
  assetInputHash,
  assetKinds,
  characterFor,
  isStale,
} from './character.js';

export type {
  DetachmentKind,
  ForeignMagicPolicy,
  MageKind,
  TranslatedKind,
  TranslatedParadigm,
  TranslationFile,
  TranslationRatio,
  TranslationRecord,
  TranslationValidationResult,
  UnknownSpeciesPolicy,
} from './translation.js';
export {
  TRANSLATION_FILES,
  loadTranslation,
  shippedTranslationDirectory,
  shippedTranslationSchemaDirectory,
  translatedKindOf,
  translationSchema,
  validateTranslation,
} from './translation.js';
