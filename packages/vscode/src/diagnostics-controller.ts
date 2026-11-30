import { parse, validate } from '@boardy/core';
import * as vscode from 'vscode';
import { DEFAULT_DOCS_BASE_URL, toDiagnosticInfo } from './diagnostics';
import { DEBOUNCE_MS, isBoardUri } from './preview';

/** Publishes core validation diagnostics for open board documents to the Problems panel. */
export class DiagnosticsController implements vscode.Disposable {
  private readonly collection = vscode.languages.createDiagnosticCollection('boardy');
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly disposables: vscode.Disposable[];

  constructor(private readonly debounceMs = DEBOUNCE_MS) {
    this.disposables = [
      this.collection,
      vscode.workspace.onDidOpenTextDocument((d) => this.refresh(d)),
      vscode.workspace.onDidChangeTextDocument((e) => this.schedule(e.document)),
      vscode.workspace.onDidCloseTextDocument((d) => this.clear(d.uri)),
      // VS Code keeps a closed document loaded for a while, so also react to the tab closing.
      vscode.window.tabGroups.onDidChangeTabs(() => this.syncWithTabs()),
    ];
    for (const d of vscode.workspace.textDocuments) this.refresh(d);
  }

  private schedule(document: vscode.TextDocument): void {
    if (!isBoardUri(document.uri)) return;
    const key = document.uri.toString();
    const pending = this.timers.get(key);
    if (pending) clearTimeout(pending);
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key);
        this.refresh(document);
      }, this.debounceMs),
    );
  }

  private syncWithTabs(): void {
    const tabbed = new Set<string>();
    for (const tab of vscode.window.tabGroups.all.flatMap((g) => g.tabs)) {
      if (tab.input instanceof vscode.TabInputText) tabbed.add(tab.input.uri.toString());
    }
    this.collection.forEach((uri) => {
      if (!tabbed.has(uri.toString())) this.clear(uri);
    });
    for (const d of vscode.workspace.textDocuments) {
      if (tabbed.has(d.uri.toString()) && !this.collection.has(d.uri)) this.refresh(d);
    }
  }

  private clear(uri: vscode.Uri): void {
    const key = uri.toString();
    const pending = this.timers.get(key);
    if (pending) clearTimeout(pending);
    this.timers.delete(key);
    this.collection.delete(uri);
  }

  private refresh(document: vscode.TextDocument): void {
    if (!isBoardUri(document.uri) || document.isClosed) return;
    const base = vscode.workspace
      .getConfiguration('boardy')
      .get<string>('docsBaseUrl', DEFAULT_DOCS_BASE_URL);
    const diagnostics = validate(parse(document.getText()), { now: new Date() }).map((d) => {
      const lineIndex = Math.min(Math.max(d.line - 1, 0), document.lineCount - 1);
      const info = toDiagnosticInfo(d, document.lineAt(lineIndex).text, base);
      const { startLine, startCharacter, endLine, endCharacter } = info.range;
      const out = new vscode.Diagnostic(
        new vscode.Range(startLine, startCharacter, endLine, endCharacter),
        info.message,
        info.severity === 'error'
          ? vscode.DiagnosticSeverity.Error
          : vscode.DiagnosticSeverity.Warning,
      );
      out.source = info.source;
      out.code = { value: info.code.value, target: vscode.Uri.parse(info.code.target) };
      return out;
    });
    this.collection.set(document.uri, diagnostics);
  }

  dispose(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const d of this.disposables) d.dispose();
  }
}
