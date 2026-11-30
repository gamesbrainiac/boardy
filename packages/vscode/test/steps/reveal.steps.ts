import * as assert from 'node:assert/strict';
import { After, Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import type { BoardyApi } from '../../src/extension';
import { waitFor } from '../support/poll';

async function getApi(): Promise<BoardyApi> {
  const ext = vscode.extensions.getExtension<BoardyApi>('boardy.boardy-vscode');
  assert.ok(ext, 'extension boardy.boardy-vscode not found');
  return ext.isActive ? ext.exports : await ext.activate();
}

const notifications: string[] = [];
const originals: Partial<Record<(typeof NOTIFIERS)[number], unknown>> = {};
const NOTIFIERS = ['showErrorMessage', 'showWarningMessage', 'showInformationMessage'] as const;

function spyOnNotifications(): void {
  const win = vscode.window as unknown as Record<string, unknown>;
  for (const name of NOTIFIERS) {
    originals[name] = win[name];
    win[name] = (...args: unknown[]) => {
      notifications.push(`${name}: ${String(args[0])}`);
      return Promise.resolve(undefined);
    };
  }
}

After(() => {
  const win = vscode.window as unknown as Record<string, unknown>;
  for (const name of NOTIFIERS) {
    if (originals[name]) win[name] = originals[name];
    delete originals[name];
  }
  notifications.length = 0;
});

let before: { line: number; character: number } | undefined;

function boardEditor(): vscode.TextEditor {
  const editor = vscode.window.visibleTextEditors.find((e) =>
    e.document.uri.path.endsWith('plan.board.md'),
  );
  assert.ok(editor, 'plan.board.md editor not visible');
  return editor;
}

Given(
  "an open preview for {string} where {word}'s heading is on line {int}",
  async (name: string, id: string, line: number) => {
    const api = await getApi();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    api.preview.reset();
    const doc = await vscode.workspace.openTextDocument(
      vscode.Uri.joinPath(vscode.workspace.workspaceFolders?.[0]?.uri as vscode.Uri, name),
    );
    const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
    assert.match(doc.lineAt(line - 1).text, new RegExp(`^### ${id} `));
    editor.selection = new vscode.Selection(0, 0, 0, 0);
    await vscode.commands.executeCommand('boardy.preview.open');
    await waitFor(() => api.preview.testState.isOpen, { message: 'preview to open' });
  },
);

When('the preview posts a reveal message for {word}', async (id: string) => {
  const api = await getApi();
  // The line is deliberately stale: the extension must locate the task by id.
  await api.preview.simulateWebviewMessage({ type: 'boardy/reveal', taskId: id, line: 1 });
});

When(
  'the preview posts a reveal message for {word}, which no longer exists',
  async (id: string) => {
    const api = await getApi();
    const { selection } = boardEditor();
    spyOnNotifications();
    before = { line: selection.active.line, character: selection.active.character };
    await api.preview.simulateWebviewMessage({ type: 'boardy/reveal', taskId: id, line: 1 });
  },
);

Then(
  'the source editor is focused with the cursor on line {int} and the line is visible',
  async (line: number) => {
    await waitFor(() => vscode.window.activeTextEditor?.selection.active.line === line - 1, {
      message: `cursor on line ${line}`,
    });
    const editor = vscode.window.activeTextEditor;
    assert.ok(editor?.document.uri.path.endsWith('reveal.board.md'));
    assert.ok(
      editor?.visibleRanges.some((r) => r.start.line <= line - 1 && line - 1 <= r.end.line),
    );
  },
);

Then('no editor selection changes and no error is shown', async () => {
  const api = await getApi();
  assert.ok(before);
  const { selection } = boardEditor();
  assert.deepEqual({ line: selection.active.line, character: selection.active.character }, before);
  assert.deepEqual(api.preview.testState.infoMessages, []);
  assert.deepEqual(notifications, []);
});
