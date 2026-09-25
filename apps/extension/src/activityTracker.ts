import * as vscode from 'vscode';
import { ActivityEvent } from './types';
import { Logger } from './logger';

export type ActivityCallback = (event: ActivityEvent) => void;

export class ActivityTracker implements vscode.Disposable {
  private disposables: vscode.Disposable[] = [];
  private onActivityCallback: ActivityCallback;
  private lastEventTime = 0;
  private MIN_EVENT_INTERVAL_MS = 1000; // Debounce events within 1 second

  constructor(onActivity: ActivityCallback) {
    this.onActivityCallback = onActivity;
    this.registerListeners();
    Logger.info('ActivityTracker initialized');
  }

  private registerListeners() {
    this.disposables.push(
      vscode.workspace.onDidChangeTextDocument(e => this.handleTextDocumentChange(e)),
      vscode.workspace.onDidSaveTextDocument(doc => this.handleTextDocumentSave(doc)),
      vscode.window.onDidChangeActiveTextEditor(editor => this.handleActiveEditorChange(editor))
    );
  }

  private handleTextDocumentChange(e: vscode.TextDocumentChangeEvent) {
    if (!e.document || e.document.uri.scheme !== 'file') return;
    if (e.contentChanges.length === 0) return; // No actual text change

    const now = Date.now();
    if (now - this.lastEventTime < this.MIN_EVENT_INTERVAL_MS) {
      return; // Skip duplicate rapid typing events
    }
    this.lastEventTime = now;

    this.emitActivity('edit', e.document);
  }

  private handleTextDocumentSave(doc: vscode.TextDocument) {
    if (!doc || doc.uri.scheme !== 'file') return;
    this.emitActivity('save', doc);
  }

  private handleActiveEditorChange(editor: vscode.TextEditor | undefined) {
    if (!editor || !editor.document || editor.document.uri.scheme !== 'file') return;
    this.emitActivity('focus', editor.document);
  }

  private emitActivity(type: 'edit' | 'save' | 'focus', doc: vscode.TextDocument) {
    const languageId = doc.languageId || 'plaintext';
    
    // Extract sanitized workspace / project name
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(doc.uri);
    const workspaceName = workspaceFolder ? workspaceFolder.name : (vscode.workspace.name || 'Standalone Files');
    
    // Extract only file basename for privacy (no full local path)
    const pathParts = doc.fileName.split(/[/\\]/);
    const safeFileName = pathParts[pathParts.length - 1] || 'file';

    const event: ActivityEvent = {
      type,
      languageId,
      fileName: safeFileName,
      workspaceName,
      projectName: workspaceName,
      timestamp: Date.now()
    };

    Logger.info(`Activity detected: [${type}] ${safeFileName} (${languageId}) in ${workspaceName}`);
    this.onActivityCallback(event);
  }

  public dispose() {
    this.disposables.forEach(d => d.dispose());
    this.disposables = [];
    Logger.info('ActivityTracker disposed');
  }
}
