import * as assert from 'node:assert/strict';
import { After, Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import type { BoardyApi } from '../../src/extension';
import { waitFor } from '../support/poll';

let api: BoardyApi | undefined;

async function getApi(): Promise<BoardyApi> {
  if (api) return api;
  const ext = vscode.extensions.getExtension<BoardyApi>('boardy.boardy-vscode');
  assert.ok(ext, 'extension boardy.boardy-vscode not found');
  api = await ext.activate();
  return api ?? ext.exports;
}

async function openFile(name: string): Promise<vscode.TextDocument> {
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root.uri, name));
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
  return doc;
}

const COMMANDS: Record<string, string> = {
  'Boardy: Open Preview to the Side': 'boardy.preview.open',
  'Boardy: Open Board Preview': 'boardy.preview.openHere',
};

Given('{string} is the active editor', async (name: string) => {
  (await getApi()).preview.reset();
  await openFile(name);
});

Given('the active editor is {string}', async (name: string) => {
  (await getApi()).preview.reset();
  await openFile(name);
});

When('the user runs {string}', async (title: string) => {
  const command = COMMANDS[title];
  assert.ok(command, `unknown command title ${title}`);
  await getApi();
  await vscode.commands.executeCommand(command);
});

When('a preview is opened', async () => {
  const { preview } = await getApi();
  preview.reset();
  await openFile('plan.board.md');
  await vscode.commands.executeCommand('boardy.preview.open');
});

Then(
  'a webview titled {string} opens in the editor group beside the source',
  async (title: string) => {
    const { preview } = await getApi();
    await waitFor(() => preview.testState.isOpen, { message: 'preview to open' });
    const state = preview.testState;
    assert.equal(state.title, title);
    const column = await waitFor(() => preview.testState.viewColumn, { message: 'view column' });
    assert.notEqual(column, vscode.window.activeTextEditor?.viewColumn);
    assert.equal(column, vscode.ViewColumn.Two);
  },
);

Then('it renders the board parsed from the current document text', async () => {
  const { preview } = await getApi();
  const doc = vscode.window.activeTextEditor?.document;
  assert.ok(doc);
  const update = await waitFor(() => preview.testState.messages.find((m) => m.type === 'update'), {
    message: 'update message',
  });
  assert.ok(update.type === 'update');
  assert.equal(update.text, doc.getText());
  assert.equal(update.uri, doc.uri.toString());
});

Then(
  'an information message says a {string} file must be active and no preview opens',
  async (suffix: string) => {
    const { preview } = await getApi();
    await waitFor(() => preview.testState.infoMessages.length > 0, {
      message: 'information message',
    });
    const state = preview.testState;
    assert.ok(state.infoMessages[0]?.includes(suffix));
    assert.equal(state.isOpen, false);
  },
);

Then(
  'its HTML contains a CSP meta tag with {string}, a script nonce, and no {string} directive',
  async (directive: string, forbidden: string) => {
    const { html } = (await getApi()).preview.testState;
    const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html);
    assert.ok(meta?.[1], 'CSP meta tag missing');
    assert.ok(meta[1].includes(directive));
    const nonce = /script-src 'nonce-([A-Za-z0-9]+)'/.exec(meta[1])?.[1];
    assert.ok(nonce, 'script nonce missing');
    assert.ok(html.includes(`<script nonce="${nonce}"`));
    assert.ok(!meta[1].includes(forbidden));
  },
);

Then(
  'the webview options disable command URIs and restrict local resource roots to the media directory',
  async () => {
    const { options, mediaUri } = (await getApi()).preview.testState;
    assert.ok(options);
    assert.equal(options.enableCommandUris, false);
    assert.equal(options.enableScripts, true);
    assert.deepEqual(
      options.localResourceRoots?.map((u) => u.toString()),
      [mediaUri.toString()],
    );
  },
);

After(async () => {
  api?.preview.reset();
});
