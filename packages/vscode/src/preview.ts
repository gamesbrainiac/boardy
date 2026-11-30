import { parse } from '@boardy/core';
import * as vscode from 'vscode';
import { buildHtml, createNonce } from './csp';

export type HostMessage =
  | { type: 'update'; text: string; uri: string; version: number }
  | { type: 'deleted'; uri: string }
  | { type: 'theme'; kind: string };

export type WebviewMessage =
  | { type: 'ready' }
  | { type: 'boardy/reveal'; taskId: string; line: number; uri?: string };

export const DEBOUNCE_MS = 100;
export const RENDERER_JS = 'boardy-renderer.iife.js';
export const RENDERER_CSS = 'boardy-renderer.css';

/** Stable names for `vscode.ColorThemeKind`, consumed by the bridge as `body[data-theme]`. */
export function themeKindName(kind: vscode.ColorThemeKind): string {
  switch (kind) {
    case vscode.ColorThemeKind.Light:
      return 'light';
    case vscode.ColorThemeKind.HighContrast:
      return 'high-contrast';
    case vscode.ColorThemeKind.HighContrastLight:
      return 'high-contrast-light';
    default:
      return 'dark';
  }
}
export const BOARD_SUFFIX = '.board.md';

export function isBoardUri(uri: vscode.Uri): boolean {
  return uri.path.endsWith(BOARD_SUFFIX);
}

export function previewTitle(uri: vscode.Uri): string {
  const base = uri.path.slice(uri.path.lastIndexOf('/') + 1);
  return `Board: ${base.slice(0, -BOARD_SUFFIX.length)}`;
}

/** Owns the preview WebviewPanel, the current board URI, and a log of posted messages. */
export class PreviewController implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private currentUri: vscode.Uri | undefined;
  private readonly posted: HostMessage[] = [];
  private readonly received: WebviewMessage[] = [];
  private readonly infos: string[] = [];
  private lastHtml = '';
  private ready = false;
  private autoOpened = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly showInfo: (message: string) => unknown = (m) =>
      vscode.window.showInformationMessage(m),
    private readonly debounceMs = DEBOUNCE_MS,
  ) {
    const watcher = vscode.workspace.createFileSystemWatcher(`**/*${BOARD_SUFFIX}`);
    this.disposables.push(
      watcher,
      vscode.window.onDidChangeActiveColorTheme((theme) => this.postTheme(theme.kind)),
      watcher.onDidChange((uri) => void this.onDiskChanged(uri)),
      watcher.onDidCreate((uri) => void this.onDiskChanged(uri)),
      watcher.onDidDelete((uri) => this.onDiskDeleted(uri)),
      vscode.workspace.onDidChangeTextDocument((e) => this.onDocumentChanged(e.document)),
    );
  }

  private isCurrent(uri: vscode.Uri): boolean {
    return this.currentUri?.toString() === uri.toString();
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Trailing debounce: a burst of edits coalesces into one update from the in-memory text. */
  private onDocumentChanged(document: vscode.TextDocument): void {
    if (!this.panel || !this.isCurrent(document.uri)) return;
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.isCurrent(document.uri)) this.show(document);
    }, this.debounceMs);
  }

  /** Disk change: open documents are handled by the document-change path (it keeps unsaved edits). */
  private async onDiskChanged(uri: vscode.Uri): Promise<void> {
    if (!this.panel || !this.isCurrent(uri)) return;
    if (vscode.workspace.textDocuments.some((d) => d.uri.toString() === uri.toString())) return;
    const bytes = await vscode.workspace.fs.readFile(uri);
    if (!this.panel || !this.isCurrent(uri)) return;
    this.clearTimer();
    this.post({
      type: 'update',
      text: new TextDecoder().decode(bytes),
      uri: uri.toString(),
      version: 0,
    });
  }

  private onDiskDeleted(uri: vscode.Uri): void {
    if (!this.panel || !this.isCurrent(uri)) return;
    this.clearTimer();
    this.post({ type: 'deleted', uri: uri.toString() });
  }

  private postTheme(kind: vscode.ColorThemeKind): void {
    if (!this.panel) return;
    this.post({ type: 'theme', kind: themeKindName(kind) });
  }

  get mediaUri(): vscode.Uri {
    return vscode.Uri.joinPath(this.extensionUri, 'media');
  }

  /** Opens (or reuses) the preview for the active board editor; informs when none is active. */
  open(toSide: boolean): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !isBoardUri(editor.document.uri)) {
      this.infos.push(MUST_BE_BOARD);
      void this.showInfo(MUST_BE_BOARD);
      return;
    }
    const column = toSide ? vscode.ViewColumn.Beside : (editor.viewColumn ?? vscode.ViewColumn.One);
    if (this.panel) this.panel.reveal(column, true);
    else this.createPanel(column);
    this.show(editor.document);
  }

  /** Follows the active editor; auto-opens the first board editor when the setting is on. */
  onActiveEditorChanged(editor: vscode.TextEditor | undefined): void {
    if (!editor || !isBoardUri(editor.document.uri)) return;
    if (this.panel) {
      if (this.currentUri?.toString() !== editor.document.uri.toString())
        this.show(editor.document);
      return;
    }
    if (this.autoOpened) return;
    const enabled = vscode.workspace
      .getConfiguration('boardy.preview')
      .get<boolean>('openAutomatically', false);
    if (!enabled) return;
    this.autoOpened = true;
    this.createPanel(vscode.ViewColumn.Beside);
    this.show(editor.document);
  }

  private createPanel(column: vscode.ViewColumn): void {
    const panel = vscode.window.createWebviewPanel(
      'boardy.preview',
      'Board',
      { viewColumn: column, preserveFocus: true },
      {
        enableScripts: true,
        enableCommandUris: false,
        localResourceRoots: [this.mediaUri],
        retainContextWhenHidden: false,
      },
    );
    this.panel = panel;
    this.ready = false;
    const wv = panel.webview;
    const src = (name: string) => wv.asWebviewUri(vscode.Uri.joinPath(this.mediaUri, name));
    this.lastHtml = buildHtml({
      cspSource: wv.cspSource,
      nonce: createNonce(),
      rendererSrc: src(RENDERER_JS).toString(),
      bridgeSrc: src('bridge.js').toString(),
      stylesheetSrc: src(RENDERER_CSS).toString(),
    });
    wv.html = this.lastHtml;
    wv.onDidReceiveMessage((msg: WebviewMessage) => void this.handleMessage(msg));
    panel.onDidDispose(() => {
      this.panel = undefined;
      this.currentUri = undefined;
    });
  }

  private async handleMessage(msg: WebviewMessage): Promise<void> {
    this.received.push(msg);
    if (msg.type === 'ready') {
      this.ready = true;
      this.postTheme(vscode.window.activeColorTheme.kind);
      this.pushCurrent();
    } else if (msg.type === 'boardy/reveal') {
      await this.reveal(msg);
    }
  }

  /** Re-parses the document and locates the task by id; the message's line may be stale. */
  private async reveal(msg: { taskId: string; uri?: string }): Promise<void> {
    const uri = msg.uri ? vscode.Uri.parse(msg.uri) : this.currentUri;
    if (!uri || !isBoardUri(uri)) return;
    const document = await vscode.workspace.openTextDocument(uri);
    const task = parse(document.getText()).tasks.find((t) => t.id === msg.taskId);
    if (!task) return;
    const line = Math.min(task.span.heading, document.lineCount - 1);
    const range = new vscode.Range(line, 0, line, 0);
    const existing = vscode.window.visibleTextEditors.find(
      (e) => e.document.uri.toString() === uri.toString(),
    );
    const editor = await vscode.window.showTextDocument(document, {
      viewColumn: existing?.viewColumn ?? vscode.ViewColumn.One,
      selection: range,
      preserveFocus: false,
    });
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  /** Test hook: delivers a message as if the webview had posted it. */
  simulateWebviewMessage(msg: WebviewMessage): Promise<void> {
    return this.handleMessage(msg);
  }

  private show(document: vscode.TextDocument): void {
    if (!this.panel) return;
    this.currentUri = document.uri;
    this.panel.title = previewTitle(document.uri);
    this.post({
      type: 'update',
      text: document.getText(),
      uri: document.uri.toString(),
      version: document.version,
    });
  }

  private pushCurrent(): void {
    const doc = this.currentUri
      ? vscode.workspace.textDocuments.find((d) => d.uri.toString() === this.currentUri?.toString())
      : undefined;
    if (doc) this.show(doc);
  }

  /** Records every message; delivery waits until the webview has signalled `ready`. */
  private post(message: HostMessage): void {
    this.posted.push(message);
    if (this.ready) void this.panel?.webview.postMessage(message);
  }

  dispose(): void {
    this.reset();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }

  /** Test hooks. */
  get testState() {
    return {
      isOpen: this.panel !== undefined,
      title: this.panel?.title,
      viewColumn: this.panel?.viewColumn,
      html: this.lastHtml,
      currentUri: this.currentUri?.toString(),
      messages: [...this.posted],
      received: [...this.received],
      infoMessages: [...this.infos],
      options: this.panel?.webview.options,
      mediaUri: this.mediaUri,
    };
  }

  /** Test hook: clears closed-panel state between scenarios. */
  reset(): void {
    this.clearTimer();
    this.panel?.dispose();
    this.panel = undefined;
    this.posted.length = 0;
    this.received.length = 0;
    this.infos.length = 0;
    this.lastHtml = '';
    this.autoOpened = false;
  }
}

export const MUST_BE_BOARD = 'Boardy: a .board.md file must be active to open a preview.';
