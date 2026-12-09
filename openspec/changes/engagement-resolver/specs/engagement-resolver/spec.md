## ADDED Requirements

### Requirement: Engagement requests are validated strictly

The resolver SHALL accept a request only if it is exactly the shape contract `mages.engagement/1`
draws. A malformed request, a value out of range, a non-integer number or an unknown field MUST be
refused with status 400 and a body `{"error", "field"}` whose `field` is a JSONPath to the first
problem in a fixed order. A number written with a fraction or an exponent MUST be refused even when
it parses to an integer.

#### Scenario: Unknown field

- **WHEN** a request carries a field the contract does not name
- **THEN** the response is 400 and `field` names that field's path

#### Scenario: Float written as an integer

- **WHEN** a force's `count` is written `12.0`
- **THEN** the response is 400 at `$.<side>.forces[<i>].count`

#### Scenario: Paradigm outside its own side's laws

- **WHEN** a force names a paradigm its side's `laws.paradigms` does not list
- **THEN** the response is 400 at that force's `paradigm`

### Requirement: What the translation cannot carry is refused, not guessed

A well-formed request naming a translation, paradigm, combatant kind or species the translation
does not know MUST be refused with status 422, except a species when the translation declares a
default species, which SHALL be fought as that species and reported in `untranslated`.

#### Scenario: Unknown kind

- **WHEN** a force's `kind` matches neither an exact id nor a `prefix:*` pattern of the translation
- **THEN** the response is 422 at that force's `kind`

#### Scenario: Unknown species under a default

- **WHEN** a force's species is not mapped and the translation's default is a named species
- **THEN** the engagement is resolved and `untranslated` names the force and the species used

### Requirement: The host's laws arbitrate

The host side's enabled paradigms SHALL become its ruleset's enabled cells and nothing else, and
every attacker cast MUST be arbitrated against that ruleset by `rules-raid`. Under
`foreignMagic: forbidden`, an attacker mage whose paradigm the host does not enable SHALL hold her
nodes and cast none of them, and `untranslated` SHALL say so.

#### Scenario: Forbidden paradigm casts nothing

- **WHEN** an attacker mage's paradigm is absent from the host's laws
- **THEN** the arbiter's masked-by-host count is positive, her side removes no hit points by magic,
  and `untranslated` reads "paradigm not in host laws: cast nothing" for that force

#### Scenario: Permitted paradigm casts (positive control)

- **WHEN** the same warband meets a host whose laws include its paradigm
- **THEN** nothing is masked and the attacker removes hit points by magic

### Requirement: The response is a pure function of the request

The response SHALL be the canonical JSON of the outcome (keys sorted, no whitespace, integers only),
with `inputHash` the SHA-256 of the canonical request and `outcomeHash` the SHA-256 of the canonical
response without `outcomeHash`. Identical request bytes MUST produce identical response bytes, in
one process or in two, and every random draw MUST derive from the request's `seed`.

#### Scenario: Two processes agree

- **WHEN** the same request is sent to two freshly started resolver processes
- **THEN** both answer 200 with byte-identical bodies

#### Scenario: The seed is not ignored

- **WHEN** an evenly matched engagement is resolved under sixteen different seeds
- **THEN** at least two outcomes differ

### Requirement: Casualties are counted per force, in the caller's units

`casualties.<side>` SHALL hold one row per force, in force order, with `lost` from 0 to that force's
`count`. A detachment force's hit points and damage SHALL be its units times its strength times the
translation's declared integer ratios, capped at the translation's limits, and a force whose
strength was capped SHALL be reported in `untranslated`.

#### Scenario: Strength decides between equal numbers

- **WHEN** two forces of equal count and kind but very different strength meet
- **THEN** the stronger side loses no units and the weaker loses most of its own

### Requirement: The service reports only its own faults as 5xx

`POST /v1/engagements` SHALL answer 413 for a body over 64 KiB, whether or not a `Content-Length`
was sent, and SHALL answer 5xx only when the resolver itself fails. `GET /v1/health` SHALL name
the contract, the translation and the resolver; `GET /v1/source` SHALL offer the source under
AGPL-3.0-or-later.

#### Scenario: Oversized body

- **WHEN** a body of 65,537 bytes is posted
- **THEN** the response is 413, and a body of exactly 65,536 bytes is resolved
