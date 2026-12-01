import * as assert from 'node:assert/strict';
import { After, Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import type { BoardyApi } from '../../src/extension';
import { waitFor } from '../support/poll';

let doc: vscode.TextDocument | undefined;

function uriOf(name: string): vscode.Uri {
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  return vscode.Uri.joinPath(root.uri, name);
}

function boardyDiagnostics(uri: vscode.Uri): vscode.Diagnostic[] {
  return vscode.languages.getDiagnostics(uri).filter((d) => d.source === 'boardy');
}

function codeOf(d: vscode.Diagnostic): string | undefined {
  return typeof d.code === 'object' ? String(d.code.value) : String(d.code);
}

async function activate(): Promise<BoardyApi> {
  const ext = vscode.extensions.getExtension<BoardyApi>('boardy.boardy-vscode');
  assert.ok(ext, 'extension boardy.boardy-vscode not found');
  return ext.isActive ? ext.exports : await ext.activate();
}

async function open(name: string): Promise<vscode.TextDocument> {
  await activate();
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  const d = await vscode.workspace.openTextDocument(uriOf(name));
  await vscode.window.showTextDocument(d, vscode.ViewColumn.One);
  doc = d;
  return d;
}

Given(
  '{string} contains a task with {string} on line {int} and no {string} column',
  async (name: string, field: string, line: number, column: string) => {
    const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(uriOf(name)));
    assert.equal(text.split('\n')[line - 1], field);
    assert.ok(!text.includes(`id: ${column}`));
  },
);

When('the document is opened', async () => {
  await open('blocked.invalid.board.md');
});

Then(
  'the Problems panel shows an error with code {word} on line {int} with source {string}',
  async (code: string, line: number, source: string) => {
    assert.ok(doc);
    const uri = doc.uri;
    const found = await waitFor(
      () => vscode.languages.getDiagnostics(uri).find((d) => codeOf(d) === code),
      { message: `${code} diagnostic` },
    );
    assert.equal(found.severity, vscode.DiagnosticSeverity.Error);
    assert.equal(found.range.start.line, line - 1);
    assert.equal(found.source, source);
    assert.ok(typeof found.code === 'object' && String(found.code.target).includes('#bd021'));
  },
);

Given('a document {string} showing a BD021 error', async (name: string) => {
  const d = await open(name);
  await waitFor(() => boardyDiagnostics(d.uri).some((x) => codeOf(x) === 'BD021'), {
    message: 'BD021',
  });
});

Given('a document {string} with diagnostics in the Problems panel', async (name: string) => {
  const d = await open(name);
  await waitFor(() => boardyDiagnostics(d.uri).length > 0, { message: 'diagnostics' });
});

When('the user corrects the status to a valid column id', async () => {
  assert.ok(doc);
  const at = doc.getText().indexOf('blocked');
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(doc.positionAt(at), doc.positionAt(at + 7)), 'doing');
  assert.ok(await vscode.workspace.applyEdit(edit));
});

Then('the BD021 diagnostic disappears', async () => {
  assert.ok(doc);
  const uri = doc.uri;
  await waitFor(() => !boardyDiagnostics(uri).some((d) => codeOf(d) === 'BD021'), {
    message: 'BD021 to disappear',
  });
});

When('the document is closed', async () => {
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
});

Then('its Boardy diagnostics are removed', async () => {
  assert.ok(doc);
  const uri = doc.uri;
  await waitFor(() => boardyDiagnostics(uri).length === 0, { message: 'diagnostics cleared' });
});

Given('an open file {string} that is not a board', async (name: string) => {
  await open(name);
});

When('the extension is active', async () => {
  await activate();
});

Then('no Boardy diagnostics are reported for it', async () => {
  assert.ok(doc);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(boardyDiagnostics(doc.uri).length, 0);
});

After(async () => {
  if (doc?.isDirty) {
    await vscode.window.showTextDocument(doc);
    await vscode.commands.executeCommand('workbench.action.files.revert');
  }
  doc = undefined;
});
