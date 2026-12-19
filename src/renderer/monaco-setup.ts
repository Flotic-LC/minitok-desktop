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
    { token: 'function', foreground: '0a84ff' },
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

monaco.editor.defineTheme('minitok-light', {
  base: 'vs',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '8e8e93', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'bf1a3a' },
    { token: 'operator.keyword', foreground: 'bf1a3a' },
    { token: 'string', foreground: '1f7a2f' },
    { token: 'number', foreground: 'c05a00' },
    { token: 'regexp', foreground: 'd70015' },
    { token: 'type', foreground: '0550ae' },
    { token: 'class', foreground: '0550ae' },
    { token: 'function', foreground: '0040dd' },
    { token: 'tag', foreground: 'bf1a3a' },
    { token: 'attribute.name', foreground: 'c05a00' },
    { token: 'attribute.value', foreground: '1f7a2f' },
    { token: 'delimiter', foreground: '8e8e93' },
  ],
  colors: {
    'editor.background': '#ffffff',
    'editor.foreground': '#1c1c1e',
    'editorCursor.foreground': '#007aff',
    'editorCursor.background': '#ffffff',
    'editor.selectionBackground': '#007aff40',
    'editor.inactiveSelectionBackground': '#007aff24',
    'editor.lineHighlightBackground': '#f5f5f7',
    'editor.lineHighlightBorder': '#ffffff00',
    'editorLineNumber.foreground': '#aeaeb2',
    'editorLineNumber.activeForeground': '#1c1c1e',
    'editorIndentGuide.background1': '#e5e5ea',
    'editorIndentGuide.activeBackground1': '#d1d1d6',
    'editorWhitespace.foreground': '#d1d1d6',
    'editorWidget.background': '#f5f5f7',
    'editorWidget.border': '#d1d1d6',
    'editorSuggestWidget.background': '#ffffff',
    'editorSuggestWidget.border': '#d1d1d6',
    'editorSuggestWidget.selectedBackground': '#007aff',
    'editorSuggestWidget.selectedForeground': '#ffffff',
    'editorHoverWidget.background': '#f5f5f7',
    'editorHoverWidget.border': '#d1d1d6',
    'editorGutter.background': '#ffffff',
    'editorBracketMatch.background': '#007aff2e',
    'editorBracketMatch.border': '#007aff',
    'editor.findMatchBackground': '#ff950052',
    'editor.findMatchHighlightBackground': '#ff950033',
    'editorLink.activeForeground': '#007aff',
    'scrollbarSlider.background': '#1c1c1e1f',
    'scrollbarSlider.hoverBackground': '#1c1c1e3d',
    'scrollbarSlider.activeBackground': '#1c1c1e52',
    'minimap.background': '#ffffff',
  },
});
