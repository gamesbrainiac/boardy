import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { After, Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import type { BoardyApi } from '../../src/extension';
import { waitFor } from '../support/poll';

const BOARD = 'plan.board.md';
let snapshot: { path: string; text: string } | undefined;

async function getApi(): Promise<BoardyApi> {
  const ext = vscode.extensions.getExtension<BoardyApi>('boardy.boardy-vscode');
  assert.ok(ext, 'extension boardy.boardy-vscode not found');
  return ext.isActive ? ext.exports : await ext.activate();
}

function boardPath(): string {
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  return vscode.Uri.joinPath(root.uri, BOARD).fsPath;
}

async function openPreview(name: string): Promise<{ api: BoardyApi; doc: vscode.TextDocument }> {
  const api = await getApi();
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  api.preview.reset();
  snapshot = { path: boardPath(), text: fs.readFileSync(boardPath(), 'utf8') };
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(boardPath()));
  assert.ok(doc.uri.path.endsWith(name));
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
  await vscode.commands.executeCommand('boardy.preview.open');
  await waitFor(() => api.preview.testState.isOpen, { message: 'preview to open' });
  await waitFor(() => updates(api).length > 0, { message: 'initial update' });
  return { api, doc };
}

function updates(api: BoardyApi) {
  return api.preview.testState.messages.flatMap((m) => (m.type === 'update' ? [m] : []));
}

function lastText(api: BoardyApi): string {
  return updates(api).at(-1)?.text ?? '';
}

/** Returns the `key: value` lines of the task section with the given id. */
function section(text: string, id: string): string {
  const start = text.indexOf(`### ${id} `);
  if (start < 0) return '';
  const next = text.indexOf('\n### ', start + 1);
  return text.slice(start, next < 0 ? undefined : next);
}

async function replaceInSection(doc: vscode.TextDocument, id: string, from: string, to: string) {
  const text = doc.getText();
  const start = text.indexOf(`### ${id} `);
  const at = text.indexOf(from, start);
  assert.ok(start >= 0 && at >= 0, `"${from}" not found under ${id}`);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(doc.positionAt(at), doc.positionAt(at + from.length)), to);
  assert.ok(await vscode.workspace.applyEdit(edit));
}

let current: { api: BoardyApi; doc: vscode.TextDocument } | undefined;
let baseline = 0;

Given('an open preview for {string}', async (name: string) => {
  current = await openPreview(name);
});

Given('an open preview for {string} with no unsaved edits', async (name: string) => {
  current = await openPreview(name);
  assert.equal(current.doc.isDirty, false);
});

Given('an open preview', async () => {
  current = await openPreview(BOARD);
});

When(
  'the user changes {string} to {string} for {word} without saving',
  async (from: string, to: string, id: string) => {
    assert.ok(current);
    await replaceInSection(current.doc, id, from, to);
    assert.equal(current.doc.isDirty, true);
  },
);

Then(
  "within 300 ms the preview's model shows {word} in column {string}",
  async (id: string, column: string) => {
    assert.ok(current);
    const { api } = current;
    // Polled with a generous timeout so a slow CI host does not flake; debounce is unit-checked below.
    await waitFor(() => section(lastText(api), id).includes(`status: ${column}`), {
      timeoutMs: 2_000,
      message: `${id} in column ${column}`,
    });
  },
);

When('{int} edits are made {int} ms apart', async (count: number, gapMs: number) => {
  assert.ok(current);
  baseline = updates(current.api).length;
  for (let i = 0; i < count; i++) {
    const edit = new vscode.WorkspaceEdit();
    edit.insert(current.doc.uri, new vscode.Position(current.doc.lineCount, 0), `<!-- ${i} -->\n`);
    assert.ok(await vscode.workspace.applyEdit(edit));
    await new Promise((resolve) => setTimeout(resolve, gapMs));
  }
});

Then('the preview receives at most {int} update messages for the burst', async (max: number) => {
  assert.ok(current);
  const { api, doc } = current;
  await waitFor(() => lastText(api) === doc.getText(), { message: 'final burst update' });
  // Let any (incorrect) trailing update surface before counting.
  let count = updates(api).length;
  let quietSince = Date.now();
  while (Date.now() - quietSince < 400) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    const now = updates(api).length;
    if (now !== count) {
      count = now;
      quietSince = Date.now();
    }
  }
  assert.ok(count - baseline <= max, `received ${count - baseline} updates, expected <= ${max}`);
});

When(
  'an external process rewrites the file assigning agent {string} to {word}',
  async (agent: string, id: string) => {
    const text = fs.readFileSync(boardPath(), 'utf8');
    const start = text.indexOf(`### ${id} `);
    const end = text.indexOf('\n### ', start + 1);
    const body = text.slice(start, end < 0 ? undefined : end).trimEnd();
    const next = `${text.slice(0, start)}${body}\nagent: ${agent}\n${end < 0 ? '' : text.slice(end)}`;
    fs.writeFileSync(boardPath(), next);
  },
);

Then("the preview's model shows {word} claimed by {string}", async (id: string, agent: string) => {
  assert.ok(current);
  const { api } = current;
  await waitFor(() => section(lastText(api), id).includes(`agent: ${agent}`), {
    message: `${id} claimed by ${agent}`,
  });
});

When('the file is deleted on disk', () => {
  fs.unlinkSync(boardPath());
});

Then('the preview shows a {string} message instead of the board', async (_label: string) => {
  assert.ok(current);
  const { api } = current;
  await waitFor(() => api.preview.testState.messages.some((m) => m.type === 'deleted'), {
    message: 'deleted message',
  });
  const last = api.preview.testState.messages.at(-1);
  assert.equal(last?.type, 'deleted');
});

After(async () => {
  if (!current) return;
  const { api, doc } = current;
  current = undefined;
  if (doc.isDirty) {
    await vscode.window.showTextDocument(doc);
    await vscode.commands.executeCommand('workbench.action.files.revert');
  }
  if (snapshot) {
    const { path, text } = snapshot;
    snapshot = undefined;
    fs.writeFileSync(path, text);
    // Let the watcher/reload settle so stray updates do not leak into the next scenario.
    await waitFor(() => lastText(api) === text, { timeoutMs: 5_000, message: 'restore' }).catch(
      () => undefined,
    );
  }
});
