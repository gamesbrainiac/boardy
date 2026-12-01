import * as assert from 'node:assert/strict';
import { After, Given, Then, When } from '@cucumber/cucumber';
import * as vscode from 'vscode';
import type { BoardyApi } from '../../src/extension';
import { waitFor } from '../support/poll';

const THEME_NAMES: Record<string, string> = {
  light: 'Default Light Modern',
  dark: 'Default Dark Modern',
};

// Theme changes persist in the test profile, so remember the value to restore after each scenario.
let savedTheme: { value: unknown } | undefined;
let htmlBeforeChange: string | undefined;

async function getApi(): Promise<BoardyApi> {
  const ext = vscode.extensions.getExtension<BoardyApi>('boardy.boardy-vscode');
  assert.ok(ext, 'extension boardy.boardy-vscode not found');
  return ext.isActive ? ext.exports : await ext.activate();
}

async function boardText(name: string): Promise<{ text: string; titles: string[] }> {
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root.uri, name));
  const titles = [...doc.getText().matchAll(/^###\s+\S+\s+(.+)$/gm)].map((m) => m[1]?.trim() ?? '');
  assert.ok(titles.length > 0, 'fixture has no task titles');
  return { text: doc.getText(), titles };
}

When('the color theme changes to {string}', async (kind: string) => {
  const name = THEME_NAMES[kind];
  assert.ok(name, `unknown theme kind ${kind}`);
  const { preview } = await getApi();
  htmlBeforeChange = preview.testState.html;
  const config = vscode.workspace.getConfiguration();
  savedTheme ??= { value: config.inspect<string>('workbench.colorTheme')?.globalValue };
  await config.update('workbench.colorTheme', name, vscode.ConfigurationTarget.Global);
});

Then(
  'the webview receives a {string} message with kind {string}',
  async (type: string, kind: string) => {
    const { preview } = await getApi();
    await waitFor(
      () =>
        preview.testState.messages.find((m) => m.type === type && 'kind' in m && m.kind === kind),
      { message: `${type} message with kind ${kind}`, timeoutMs: 15_000 },
    );
  },
);

Then('the same preview panel stays open with its HTML unchanged', async () => {
  const { preview } = await getApi();
  const state = preview.testState;
  assert.ok(state.isOpen, 'preview panel closed');
  // The HTML carries a per-load nonce, so an identical string means the panel was not rebuilt.
  assert.equal(state.html, htmlBeforeChange);
});

Then('the webview HTML contains no board text', async () => {
  const { preview } = await getApi();
  const { titles } = await boardText('plan.board.md');
  const html = preview.testState.html;
  assert.ok(html.length > 0, 'no HTML recorded');
  for (const title of titles) assert.ok(!html.includes(title), `HTML leaks "${title}"`);
});

Then('the board text arrives only in the {string} message log', async (type: string) => {
  const { preview } = await getApi();
  const { text, titles } = await boardText('plan.board.md');
  const update = await waitFor(
    () => preview.testState.messages.find((m) => m.type === type && 'text' in m),
    { message: `${type} message` },
  );
  assert.ok('text' in update && update.text === text, 'update text is not the document text');
  for (const m of preview.testState.messages) {
    if (m.type === type) continue;
    const serialized = JSON.stringify(m);
    for (const title of titles)
      assert.ok(!serialized.includes(title), `${m.type} message leaks board text`);
  }
});

After(async () => {
  const { preview } = await getApi();
  if (savedTheme) {
    await vscode.workspace
      .getConfiguration()
      .update('workbench.colorTheme', savedTheme.value, vscode.ConfigurationTarget.Global);
    savedTheme = undefined;
  }
  htmlBeforeChange = undefined;
  preview.reset();
});

Given('a task title containing {string}', async (title: string) => {
  const { titles } = await boardText('plan.board.md');
  assert.ok(titles.includes(title), `plan.board.md has no task titled ${title}`);
});

When('the preview is opened and updated', async () => {
  const { preview } = await getApi();
  preview.reset();
  const root = vscode.workspace.workspaceFolders?.[0];
  assert.ok(root, 'no workspace folder');
  const doc = await vscode.workspace.openTextDocument(
    vscode.Uri.joinPath(root.uri, 'plan.board.md'),
  );
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
  await vscode.commands.executeCommand('boardy.preview.open');
  await waitFor(() => preview.testState.messages.find((m) => m.type === 'update'), {
    message: 'update message',
  });
});
