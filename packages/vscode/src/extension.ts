import * as vscode from 'vscode';
import { DiagnosticsController } from './diagnostics-controller';
import { PreviewController } from './preview';
import { StatusBarController } from './status-bar-controller';

export interface BoardyApi {
  preview: PreviewController;
  diagnostics: DiagnosticsController;
  statusBar: StatusBarController;
}

export function activate(context: vscode.ExtensionContext): BoardyApi {
  const preview = new PreviewController(context.extensionUri);
  const diagnostics = new DiagnosticsController();
  const statusBar = new StatusBarController();
  context.subscriptions.push(
    preview,
    diagnostics,
    statusBar,
    vscode.window.onDidChangeActiveTextEditor((e) => {
      preview.onActiveEditorChanged(e);
      statusBar.onActiveEditorChanged(e);
    }),
    vscode.commands.registerCommand('boardy.preview.open', () => preview.open(true)),
    vscode.commands.registerCommand('boardy.preview.openHere', () => preview.open(false)),
  );
  preview.onActiveEditorChanged(vscode.window.activeTextEditor);
  statusBar.onActiveEditorChanged(vscode.window.activeTextEditor);
  return { preview, diagnostics, statusBar };
}
