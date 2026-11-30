import * as assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import type { BoardyApi } from '../../src/extension';
import { waitFor } from '../support/poll';

let board: string | undefined;

async function getApi(): Promise<BoardyApi> {
  const ext = vscode.extensions.getExtension<BoardyApi>('boardy.boardy-vscode');
  assert.ok(ext, 'extension boardy.boardy-vscode not found');
  return ext.isActive ? ext.exports : await ext.activate();
}

async function openFile(name: string): Promise<void> {
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root.uri, name));
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
}

Given(
  'a board {string} with 3 claimed tasks, 5 ready tasks, and 1 task with an expired lease',
  async (name: string) => {
    await getApi();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    board = name;
  },
);

When('it is the active editor', async () => {
  assert.ok(board, 'no board set by a Given step');
  await openFile(board);
});

Then('the status bar item text contains {string}', async (text: string) => {
  const api = await getApi();
  await waitFor(() => api.statusBar.testState.text.includes(text) || undefined, {
    message: `status bar text containing "${text}"`,
  });
});

Given('the status bar item is visible for {string}', async (name: string) => {
  const api = await getApi();
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  await openFile(name);
  await waitFor(() => api.statusBar.testState.visible || undefined, {
    message: 'status bar item to be visible',
  });
});

Then('the item is hidden', async () => {
  const api = await getApi();
  await waitFor(() => !api.statusBar.testState.visible || undefined, {
    message: 'status bar item to be hidden',
  });
});
