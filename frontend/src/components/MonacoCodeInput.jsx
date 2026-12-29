import React, { useEffect, useRef } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/languages/definitions/cpp/register.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import { dispatchEditorShortcut } from '../utils/editorShortcuts';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

export default function MonacoCodeInput({ value, onChange, onSave, onRun, onSubmit, runEnabled, submitEnabled, preferences, onEscape, modelPath }) {
  const editorRef = useRef(null);
  const providerRef = useRef(null);
  const actions = useRef({ onSave, onRun, onSubmit, runEnabled, submitEnabled, onEscape });
  actions.current = { onSave, onRun, onSubmit, runEnabled, submitEnabled, onEscape };
  const keyHandlerRef = useRef(null);
  useEffect(() => () => {
    if (editorRef.current && keyHandlerRef.current) editorRef.current.getDomNode()?.removeEventListener('keydown', keyHandlerRef.current, true);
    providerRef.current?.dispose(); providerRef.current = null; editorRef.current = null;
  }, []);
  const handleMount = (editor, instance) => {
    editorRef.current = editor;
    keyHandlerRef.current = event => dispatchEditorShortcut(event, actions.current);
    editor.getDomNode()?.addEventListener('keydown', keyHandlerRef.current, true);
    providerRef.current = instance.languages.registerCompletionItemProvider('cpp', {
      provideCompletionItems(model, position) {
        const range = model.getWordUntilPosition(position);
        const replacement = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: range.startColumn, endColumn: range.endColumn };
        return { suggestions: [
          { label: 'for loop', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n    $0\n}', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'C++ for loop' },
          { label: 'if statement', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'if (${1:condition}) {\n    $0\n}', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'C++ if statement' },
          { label: 'range for', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'for (const auto& ${1:item} : ${2:items}) {\n    $0\n}', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'C++ range loop' },
          { label: 'vector', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'vector<${1:int}> ${2:values};', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'STL vector declaration' },
          { label: 'unordered_map', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'unordered_map<${1:int}, ${2:int}> ${3:lookup};', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'STL hash map declaration' },
          { label: 'sort', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'sort(${1:values}.begin(), ${1:values}.end());', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'STL sort' },
          { label: 'lower_bound', kind: instance.languages.CompletionItemKind.Snippet, insertText: 'lower_bound(${1:values}.begin(), ${1:values}.end(), ${2:target});', insertTextRules: instance.languages.CompletionItemInsertTextRule.InsertAsSnippet, range: replacement, detail: 'STL binary search helper' },
        ] };
      },
    });
  };
  return <Editor height="100%" path={modelPath} language="cpp" theme={preferences.theme} value={value} onChange={next => onChange(next ?? '')} onMount={handleMount}
    loading={<div className="p-4 text-sm text-slate-400">Loading local code editor...</div>}
    options={{ fontSize: preferences.fontSize, tabSize: preferences.tabSize, insertSpaces: true, lineNumbers: 'on', automaticLayout: true, wordWrap: preferences.wordWrap ? 'on' : 'off', minimap: { enabled: preferences.minimap },
      autoClosingBrackets: 'always', autoIndent: 'full', matchBrackets: 'always', folding: true,
      quickSuggestions: true, suggestOnTriggerCharacters: true, wordBasedSuggestions: 'currentDocument',
      snippetSuggestions: 'inline', tabCompletion: 'on', bracketPairColorization: { enabled: true },
      scrollBeyondLastLine: false, renderLineHighlight: 'line', padding: { top: 12, bottom: 12 } }} />;
}
