import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import { waitFor } from '../support/poll';

const EXTENSION_ID = 'boardy.boardy-vscode';

Given('a workspace containing {string}', async (name: string) => {
  const found = await vscode.workspace.findFiles(`**/${name}`, '**/node_modules/**', 1);
  assert.equal(found.length, 1, `fixture workspace has no ${name}`);
});

When('the workspace is opened', () => {
  // The extension host opened the fixture workspace at launch. Deliberately do nothing here:
  // opening a document or calling activate() would mask which activation event fired.
});

Then('the Boardy extension is active', async () => {
  const ext = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(ext, `extension ${EXTENSION_ID} not found`);
  const markdownOpen = vscode.workspace.textDocuments.some((d) => d.languageId === 'markdown');
  assert.equal(markdownOpen, false, 'a markdown document is open; onLanguage could explain it');
  await waitFor(() => ext.isActive, { message: 'activation via workspaceContains' });
});
