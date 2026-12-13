import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker&inline';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker&inline';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker&inline';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker&inline';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker&inline';

self.MonacoEnvironment = {
  getWorker(_workerId: string, label: string): Worker {
    switch (label) {
      case 'json':
        return new jsonWorker();
      case 'css':
      case 'scss':
      case 'less':
        return new cssWorker();
      case 'html':
      case 'handlebars':
      case 'razor':
        return new htmlWorker();
      case 'typescript':
      case 'javascript':
        return new tsWorker();
      default:
        return new editorWorker();
    }
  },
};

loader.config({ monaco });

monaco.editor.defineTheme('minitok-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '636366', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'ff375f' },
    { token: 'operator.keyword', foreground: 'ff375f' },
    { token: 'string', foreground: '30d158' },
    { token: 'number', foreground: 'ff9f0a' },
    { token: 'regexp', foreground: 'ff453a' },
    { token: 'type', foreground: '64d2ff' },
    { token: 'class', foreground: '64d2ff' },
    { token: 'function', foreground: 'bf5af2' },
    { token: 'tag', foreground: 'ff375f' },
    { token: 'attribute.name', foreground: 'ff9f0a' },
    { token: 'attribute.value', foreground: '30d158' },
    { token: 'delimiter', foreground: '8e8e93' },
  ],
  colors: {
    'editor.background': '#000000',
    'editor.foreground': '#f5f5f7',
    'editorCursor.foreground': '#0a84ff',
    'editorCursor.background': '#000000',
    'editor.selectionBackground': '#0a84ff52',
    'editor.inactiveSelectionBackground': '#0a84ff2e',
    'editor.lineHighlightBackground': '#1c1c1e',
    'editor.lineHighlightBorder': '#00000000',
    'editorLineNumber.foreground': '#636366',
    'editorLineNumber.activeForeground': '#ebebf5',
    'editorIndentGuide.background1': '#2c2c2e',
    'editorIndentGuide.activeBackground1': '#3a3a3c',
    'editorWhitespace.foreground': '#3a3a3c',
    'editorWidget.background': '#1c1c1e',
    'editorWidget.border': '#545458',
    'editorSuggestWidget.background': '#2c2c2e',
    'editorSuggestWidget.border': '#545458',
    'editorSuggestWidget.selectedBackground': '#0a84ff',
    'editorSuggestWidget.selectedForeground': '#ffffff',
    'editorHoverWidget.background': '#2c2c2e',
    'editorHoverWidget.border': '#545458',
    'editorGutter.background': '#000000',
    'editorBracketMatch.background': '#0a84ff2e',
    'editorBracketMatch.border': '#0a84ff',
    'editor.findMatchBackground': '#ff9f0a52',
    'editor.findMatchHighlightBackground': '#ff9f0a2e',
    'editorLink.activeForeground': '#0a84ff',
    'scrollbarSlider.background': '#ffffff24',
    'scrollbarSlider.hoverBackground': '#ffffff3d',
    'scrollbarSlider.activeBackground': '#ffffff52',
    'minimap.background': '#000000',
  },
});
