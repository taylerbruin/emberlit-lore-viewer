import * as path from "node:path";
import * as vscode from "vscode";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { readLorePackage, type LorePackage } from "./lore";
import { renderError, renderPackage } from "./webview";

const VIEW_TYPE = "emberlit.loreViewer";

class LoreDocument implements vscode.CustomDocument {
  constructor(readonly uri: vscode.Uri) {}

  dispose(): void {}
}

class LoreEditorProvider implements vscode.CustomReadonlyEditorProvider<LoreDocument> {
  private sqlPromise: Promise<SqlJsStatic> | undefined;

  constructor(private readonly extensionUri: vscode.Uri) {}

  openCustomDocument(uri: vscode.Uri): LoreDocument {
    return new LoreDocument(uri);
  }

  async resolveCustomEditor(
    document: LoreDocument,
    panel: vscode.WebviewPanel,
  ): Promise<void> {
    const mediaUri = vscode.Uri.joinPath(this.extensionUri, "media");
    panel.webview.options = {
      enableScripts: false,
      localResourceRoots: [mediaUri],
    };
    const resources = {
      stylesheetUri: panel.webview.asWebviewUri(
        vscode.Uri.joinPath(mediaUri, "viewer.css"),
      ).toString(),
      cspSource: panel.webview.cspSource,
    };

    try {
      const bytes = await vscode.workspace.fs.readFile(document.uri);
      const SQL = await this.getSql();
      const lorePackage = readLorePackage(bytes, SQL);
      const template = await this.getTemplate("package.html");
      panel.webview.html = renderPackage(template, lorePackage, resources);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(`Failed to open LORE package: ${detail}`);
      const template = await this.getTemplate("error.html");
      panel.webview.html = renderError(template, detail, resources);
    }
  }

  private async getTemplate(name: "package.html" | "error.html"): Promise<string> {
    const uri = vscode.Uri.joinPath(this.extensionUri, "media", name);
    const bytes = await vscode.workspace.fs.readFile(uri);
    return new TextDecoder().decode(bytes);
  }

  private getSql(): Promise<SqlJsStatic> {
    this.sqlPromise ??= initSqlJs({
      locateFile: (file) => path.join(
        this.extensionUri.fsPath,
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
  const provider = new LoreEditorProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
      webviewOptions: { retainContextWhenHidden: false },
    }),
  );
}

export function deactivate(): void {}
