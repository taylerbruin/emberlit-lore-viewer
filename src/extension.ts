import * as path from "node:path";
import * as vscode from "vscode";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { readLorePackage, type LorePackage } from "./lore";

const VIEW_TYPE = "emberlit.loreViewer";

class LoreDocument implements vscode.CustomDocument {
  constructor(readonly uri: vscode.Uri) {}

  dispose(): void {}
}

class LoreEditorProvider implements vscode.CustomReadonlyEditorProvider<LoreDocument> {
  private sqlPromise: Promise<SqlJsStatic> | undefined;

  constructor(private readonly extensionPath: string) {}

  openCustomDocument(uri: vscode.Uri): LoreDocument {
    return new LoreDocument(uri);
  }

  async resolveCustomEditor(
    document: LoreDocument,
    panel: vscode.WebviewPanel,
  ): Promise<void> {
    panel.webview.options = { enableScripts: false };

    try {
      const bytes = await vscode.workspace.fs.readFile(document.uri);
      const SQL = await this.getSql();
      const lorePackage = readLorePackage(bytes, SQL);
      panel.webview.html = renderPackage(panel.webview, lorePackage);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(`Failed to open LORE package: ${detail}`);
      panel.webview.html = renderError(panel.webview, detail);
    }
  }

  private getSql(): Promise<SqlJsStatic> {
    this.sqlPromise ??= initSqlJs({
      locateFile: (file) => path.join(
        this.extensionPath,
        "node_modules",
        "sql.js",
        "dist",
        file,
      ),
    });
    return this.sqlPromise;
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const provider = new LoreEditorProvider(context.extensionPath);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
      webviewOptions: { retainContextWhenHidden: false },
    }),
  );
}

export function deactivate(): void {}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderPackage(webview: vscode.Webview, lorePackage: LorePackage): string {
  const { manifest, dependencies, records } = lorePackage;
  const dependencyRows = dependencies.length === 0
    ? '<p class="muted">No dependencies</p>'
    : `<ul>${dependencies.map((dependency) =>
        `<li><code>${escapeHtml(dependency.dependencyId)}</code> <span class="muted">${escapeHtml(dependency.versionRequirement)}</span></li>`
      ).join("")}</ul>`;

  const recordRows = records.length === 0
    ? '<tr><td colspan="5" class="muted">No records</td></tr>'
    : records.map((record) => `
        <tr>
          <td><code>${escapeHtml(record.localId)}</code></td>
          <td>${escapeHtml(record.recordType)}</td>
          <td><code>${escapeHtml(record.logicalId)}</code></td>
          <td>${record.overrideTarget === null ? '<span class="muted">—</span>' : `<code>${escapeHtml(record.overrideTarget)}</code>`}</td>
          <td><details><summary>View JSON</summary><pre>${escapeHtml(record.payload)}</pre></details></td>
        </tr>
      `).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(manifest.displayName)}</title>
  <style>
    body { color: var(--vscode-foreground); background: var(--vscode-editor-background); font-family: var(--vscode-font-family); padding: 0 1.5rem 2rem; }
    h1, h2 { font-weight: 600; }
    .meta { display: grid; grid-template-columns: max-content 1fr; gap: .35rem 1rem; }
    .meta dt { color: var(--vscode-descriptionForeground); }
    .meta dd { margin: 0; }
    table { border-collapse: collapse; width: 100%; margin-top: .75rem; }
    th, td { border: 1px solid var(--vscode-panel-border); padding: .5rem; text-align: left; vertical-align: top; }
    th { background: var(--vscode-editorWidget-background); }
    code, pre { font-family: var(--vscode-editor-font-family); }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 32rem; overflow: auto; }
    summary { cursor: pointer; color: var(--vscode-textLink-foreground); }
    .muted { color: var(--vscode-descriptionForeground); }
    .error { color: var(--vscode-errorForeground); white-space: pre-wrap; }
  </style>
</head>
<body>
  <h1>${escapeHtml(manifest.displayName)}</h1>
  <dl class="meta">
    <dt>Plugin ID</dt><dd><code>${escapeHtml(manifest.pluginId)}</code></dd>
    <dt>Plugin version</dt><dd>${escapeHtml(manifest.pluginVersion)}</dd>
    <dt>LORE schema</dt><dd>${manifest.formatVersion}</dd>
    <dt>Package kind</dt><dd>${escapeHtml(manifest.packageKind)}</dd>
  </dl>
  <h2>Dependencies</h2>
  ${dependencyRows}
  <h2>Records (${records.length})</h2>
  <table>
    <thead><tr><th>Local ID</th><th>Type</th><th>Logical ID</th><th>Overrides</th><th>Payload</th></tr></thead>
    <tbody>${recordRows}</tbody>
  </table>
</body>
</html>`;
}

function renderError(webview: vscode.Webview, message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="color: var(--vscode-errorForeground); font-family: var(--vscode-font-family); padding: 1rem">
  <h1>Could not open LORE package</h1>
  <p>${escapeHtml(message)}</p>
</body>
</html>`;
}
