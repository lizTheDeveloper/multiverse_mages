## MODIFIED Requirements

### Requirement: Package dependency graph

The workspace SHALL follow the package dependency graph in `docs/design/contracts.md` §5. A test
MUST assert the graph in CI. The engagement resolver's transport, `resolver`, SHALL depend on
`scenario` alone and nothing SHALL depend on it.

#### Scenario: Core depends on nothing

- **WHEN** the dependency-graph test runs
- **THEN** `sim-core` is asserted to have no workspace dependencies and no runtime dependencies

#### Scenario: Forbidden edge fails CI

- **WHEN** a rules package adds an import from `agent-api`
- **THEN** the dependency-graph test fails and names the offending edge

#### Scenario: Nothing depends on the client or server

- **WHEN** the dependency-graph test runs
- **THEN** no package is permitted to depend on `client-electron` or `server`

#### Scenario: The resolver is a leaf

- **WHEN** any package other than `resolver` imports `@mm/resolver`
- **THEN** the dependency-graph test fails and names the importing file
