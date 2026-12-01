const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { renderError, renderPackage } = require("../dist/webview.js");

const packageTemplate = readFileSync(join(__dirname, "..", "media", "package.html"), "utf8");
const errorTemplate = readFileSync(join(__dirname, "..", "media", "error.html"), "utf8");
const resources = {
  stylesheetUri: "vscode-resource:/media/viewer.css",
  cspSource: "vscode-resource:",
};

test("renders package data into the HTML template and escapes untrusted values", () => {
  const html = renderPackage(packageTemplate, {
    manifest: {
      displayName: "<Example>",
      pluginId: "emberlit.example",
      pluginVersion: "1.0.0",
      formatVersion: 1,
      packageKind: "base",
    },
    dependencies: [],
    records: [{
      localId: "intro",
      logicalId: "emberlit.example:intro",
      recordType: "quest",
      overrideTarget: null,
      payload: '{"description":"<unsafe>"}',
    }],
  }, resources);

  assert.match(html, /<title>&lt;Example&gt;<\/title>/);
  assert.match(html, /href="vscode-resource:\/media\/viewer\.css"/);
  assert.match(html, /style-src vscode-resource:/);
  assert.match(html, /<p class="muted">No dependencies<\/p>/);
  assert.match(html, /&quot;description&quot;:&quot;&lt;unsafe&gt;&quot;/);
  assert.doesNotMatch(html, /\{\{\w+\}\}/);
});

test("renders escaped error messages into the HTML template", () => {
  const html = renderError(errorTemplate, "<invalid>", resources);

  assert.match(html, /<p>&lt;invalid&gt;<\/p>/);
  assert.doesNotMatch(html, /\{\{\w+\}\}/);
});
