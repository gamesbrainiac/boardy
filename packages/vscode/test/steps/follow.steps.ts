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

async function openFile(name: string): Promise<vscode.TextDocument> {
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root.uri, name));
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
  return doc;
}

const setting = () => vscode.workspace.getConfiguration('boardy.preview');

async function freshState(): Promise<BoardyApi> {
  const api = await getApi();
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  api.preview.reset();
  return api;
}

function lastUpdate(api: BoardyApi) {
  const updates = api.preview.testState.messages.filter((m) => m.type === 'update');
  return updates[updates.length - 1];
}

Given('an open preview showing {string}', async (name: string) => {
  const api = await freshState();
  await openFile(name);
  await vscode.commands.executeCommand('boardy.preview.open');
  await waitFor(() => api.preview.testState.isOpen, { message: 'preview to open' });
});

When('the user focuses an editor for {string}', async (name: string) => {
  await openFile(name);
});

When('the user focuses {string}', async (name: string) => {
  await openFile(name);
});

Then(
  'the preview shows the board from {string} and its title becomes {string}',
  async (name: string, title: string) => {
    const api = await getApi();
    await waitFor(() => api.preview.testState.title === title, { message: `title ${title}` });
    const doc = await openFile(name);
    const update = await waitFor(
      () => {
        const u = lastUpdate(api);
        return u?.type === 'update' && u.uri === doc.uri.toString() ? u : undefined;
      },
      { message: `update for ${name}` },
    );
    assert.equal(update.text, doc.getText());
    assert.equal(api.preview.testState.currentUri, doc.uri.toString());
  },
);

Then('the preview continues to show {string}', async (name: string) => {
  const api = await getApi();
  // Give a wrongly-triggered switch time to surface before asserting it did not happen.
  await new Promise((resolve) => setTimeout(resolve, 300));
  const state = api.preview.testState;
  assert.ok(state.isOpen);
  assert.ok(state.currentUri?.endsWith(`/${name}`));
  assert.equal(state.title, `Board: ${name.slice(0, -'.board.md'.length)}`);
  const last = lastUpdate(api);
  assert.ok(last?.type === 'update' && last.uri.endsWith(`/${name}`));
});

Given('{string} is true', async (key: string) => {
  assert.equal(key, 'boardy.preview.openAutomatically');
  await freshState();
  await setting().update('openAutomatically', true, vscode.ConfigurationTarget.Global);
});

Given('default settings', async () => {
  await freshState();
  await setting().update('openAutomatically', undefined, vscode.ConfigurationTarget.Global);
});

When('the user opens {string}', async (name: string) => {
  await openFile(name);
});

Then('a board preview opens to the side without a command', async () => {
  const api = await getApi();
  await waitFor(() => api.preview.testState.isOpen, { message: 'auto-opened preview' });
  const column = await waitFor(() => api.preview.testState.viewColumn, { message: 'view column' });
  assert.equal(column, vscode.ViewColumn.Two);
});

Then('no preview opens', async () => {
  const api = await getApi();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(api.preview.testState.isOpen, false);
});

After(async () => {
  await setting().update('openAutomatically', undefined, vscode.ConfigurationTarget.Global);
});
