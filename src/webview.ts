import type { LorePackage } from "./lore";

export interface WebviewResources {
  stylesheetUri: string;
  cspSource: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function applyTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (placeholder, key: string) => {
    if (!Object.hasOwn(values, key)) {
      throw new Error(`Unknown webview template placeholder: ${placeholder}`);
    }
    return values[key]!;
  });
}

export function renderPackage(
  template: string,
  lorePackage: LorePackage,
  resources: WebviewResources,
): string {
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

  return applyTemplate(template, {
    displayName: escapeHtml(manifest.displayName),
    pluginId: escapeHtml(manifest.pluginId),
    pluginVersion: escapeHtml(manifest.pluginVersion),
    formatVersion: String(manifest.formatVersion),
    packageKind: escapeHtml(manifest.packageKind),
    dependencies: dependencyRows,
    recordCount: String(records.length),
    records: recordRows,
    stylesheetUri: escapeHtml(resources.stylesheetUri),
    cspSource: escapeHtml(resources.cspSource),
  });
}

export function renderError(
  template: string,
  message: string,
  resources: WebviewResources,
): string {
  return applyTemplate(template, {
    message: escapeHtml(message),
    stylesheetUri: escapeHtml(resources.stylesheetUri),
    cspSource: escapeHtml(resources.cspSource),
  });
}
