import { derive, parse } from '@boardy/core';
import * as vscode from 'vscode';
import { isBoardUri } from './preview';
import { countStates, formatStatusText } from './status';

export const STATUS_REFRESH_MS = 60_000;
export const STATUS_COMMAND = 'boardy.preview.open';

export interface StatusBarState {
  visible: boolean;
  text: string;
  command: string;
}

/**
 * Shows derived-state counts for the active board editor. Hidden for other editors. Clicking
 * the item opens the preview to the side. Counts are recomputed on editor and text changes and
 * every 60s, so lease expiry shows up without an edit.
 */
export class StatusBarController implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly disposables: vscode.Disposable[];
  private board: vscode.TextDocument | undefined;
  private visible = false;

  constructor(
    private readonly now: () => Date = () => new Date(),
    refreshMs = STATUS_REFRESH_MS,
  ) {
    this.item.command = STATUS_COMMAND;
    this.item.tooltip = 'Boardy: open preview to the side';
    this.timer = setInterval(() => this.refresh(), refreshMs);
    this.disposables = [
      this.item,
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (this.board && e.document.uri.toString() === this.board.uri.toString()) this.refresh();
      }),
    ];
  }

  onActiveEditorChanged(editor: vscode.TextEditor | undefined): void {
    if (!editor || !isBoardUri(editor.document.uri)) {
      this.board = undefined;
      this.item.hide();
      this.visible = false;
      return;
    }
    this.board = editor.document;
    this.refresh();
    this.item.show();
    this.visible = true;
  }

  refresh(): void {
    if (!this.board || this.board.isClosed) return;
    const states = derive(parse(this.board.getText()), this.now());
    this.item.text = formatStatusText(countStates(states));
  }

  /** Test hook: what the item currently shows. */
  get testState(): StatusBarState {
    return {
      visible: this.visible,
      text: this.item.text,
      command: STATUS_COMMAND,
    };
  }

  dispose(): void {
    clearInterval(this.timer);
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
