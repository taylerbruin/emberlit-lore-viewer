# Multi-plugin Composition Design

**Status:** Proposed; this design is not implemented yet.

The current viewer opens one `.lore` package. The goal is to support authoring
with multiple related plugins, resolve their masters and overrides in a
separate compiler, and give the engine one self-contained compiled plugin.

## Goals

- Let plugins build on other plugins through explicit master relationships.
- Make record identity and override targets unambiguous.
- Resolve master data and overrides deterministically, with useful diagnostics.
- Keep the engine's loading model simple: it loads one compiled plugin.
- Preserve compatible data fields even when an older master does not know about
  them.

## Terminology and identity

- A **plugin ID** identifies and namespaces a plugin.
- A **record ID** identifies a record within its owning plugin.
- A newly defined record's internal key is the pair `(plugin ID, record ID)`.
- An **override target** identifies the existing record being changed. An
  override does not create a new record identity; the compiled record keeps the
  target's key.
- The derived key does not need to be stored or shown as a separate
  user-facing "Logical ID."

Record IDs must be unique within a plugin. Plugin IDs must be unique among the
plugins being compiled.

## Masters and versions

Each plugin declares an **ordered list of direct masters**. A plugin may target
records from any direct master or transitive ancestor, but not from an
unrelated plugin.

The list order expresses precedence: earlier masters are applied first and
later-listed masters take precedence over them. The plugin being compiled is
applied after all its masters and therefore has the highest precedence.
Master ordering must be consistent with the dependency graph; missing masters,
cycles, and contradictory ordering prevent compilation.

Each master reference declares a compatible version range. The compiler
resolves that range to a concrete plugin version and records the exact
resolved versions in the build output or accompanying build metadata. Version
constraint syntax and compatibility policy still need to be specified.

Plugin release versions and record/schema versions serve different purposes:
plugin versions identify compatible plugin releases, while schema versions
describe the structure and meaning of their data.

## Override and merge rules

Overrides are applied in deterministic master order, followed by the plugin
being compiled.

For JSON payloads:

- Objects merge recursively. Properties omitted by an override are inherited.
- Scalars and `null` replace the inherited value.
- Arrays are replaced as whole values; array elements are not merged.
- `null` is data, not a deletion marker.
- An override may explicitly remove inherited fields using paths, for example
  `removeFields: ["/dialogue/farewell"]`. JSON Pointer is the proposed path
  syntax; its exact validation rules are still to be decided.

The compiler does not infer schema migrations. If a master renames a field,
an override using the old field name may reintroduce that field. Version and
schema compatibility checks should report this rather than silently guessing
how to migrate it.

## Conflicts and diagnostics

When different plugins write different values to the same or overlapping
field paths on the same record, the later plugin in the resolved order wins
and the compiler reports a conflict. For multiple masters, the declared
master order determines which master is later; the plugin being compiled is
last.

Diagnostics should identify the target record, field path, contributing
plugins, and winning value's source. Conflicts between overlapping paths, such
as replacing an object while another plugin changes one of its child fields,
must be detected consistently.

## Engine compatibility and additional fields

Record payloads are JSON, so adding a property such as `condition` does not
require a database column. The compiler should preserve properties it does not
interpret.

The engine should preserve unknown optional properties and may ignore
properties for which it has no behavior. A plugin that depends on a property
having runtime behavior must declare the required engine capability. A build
or load targeting an engine without that capability should fail explicitly,
not silently behave as if the feature were supported.

## Compilation outline

1. Validate plugin IDs, master references, version ranges, and the master
   graph.
2. Resolve and record exact master versions.
3. Apply masters in deterministic order to form the inherited record set.
4. Apply record additions, recursive overrides, and explicit field removals.
5. Validate override targets and required engine capabilities; emit conflict
   and compatibility diagnostics.
6. Produce one self-contained plugin for the engine, with no unresolved master
   references.

The compiler should be a separate, testable module. The viewer can later
inspect a selected plugin set, merged values, provenance, and diagnostics.

## Implementation plan

1. Specify the manifest and override format, including version constraints and
   field-removal paths.
2. Implement a deterministic compiler independently of the viewer.
3. Add focused tests for master order, ancestor overrides, recursive merging,
   arrays, `null`, removals, conflicts, missing masters, incompatible versions,
   and cycles.
4. Extend the viewer to inspect multiple plugins and explain provenance and
   conflicts.
5. Export the flattened plugin and validate that the engine can load it as one
   package.

## Decisions still to finalize

- Version range syntax and how plugin releases map to schema compatibility.
- Exact encoding and validation of `removeFields`, including behavior when a
  path does not exist.
- Whether identical writes count as conflicts, and the precise rule for
  overlapping paths.
- How plugins declare required engine capabilities and how a build selects
  its target engine version.
- The compiled plugin's ID and how provenance/build metadata is stored.
