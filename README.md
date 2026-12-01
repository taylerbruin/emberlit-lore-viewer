# Emberlit LORE Viewer

A minimal, read-only VS Code custom editor for SQLite-backed `.lore` packages.

It displays the package manifest, dependencies, and records, including formatted JSON payloads. The extension uses the bundled SQLite WebAssembly engine, so it does not depend on a system `sqlite3` executable or the SQLite version used by another VS Code extension.

## Run locally

1. Run `npm install` in this directory.
2. Open this directory (not the repository root) in VS Code.
3. Press **F5** and choose **Run Emberlit LORE Viewer** to launch the Extension Development Host. The launch profile compiles the extension first.
4. In the new VS Code window, open an `.lore` file and select **LORE Package Viewer** if prompted.

Do not run `dist/extension.js` with Node.js or Code Runner. The `vscode` module is provided by the Extension Host and is not available in a regular Node process. The package viewer is read-only; edit source content and regenerate packages rather than editing the compiled database in place.

## Design

The proposed multi-plugin composition rules and implementation plan are
documented in [Multi-plugin Composition Design](./docs/plugin-composition-design.md).
