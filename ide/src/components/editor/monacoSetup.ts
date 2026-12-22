import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker&inline';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker&inline';
import { THEME_DEFINITIONS } from '../../themes/themeRegistry';

type WorkerConstructor = new () => Worker;

let cssWorkerCtor: WorkerConstructor | null = null;
let htmlWorkerCtor: WorkerConstructor | null = null;
let tsWorkerCtor: WorkerConstructor | null = null;

export function preloadLanguageWorker(language?: string) {
  const lang = (language || '').toLowerCase();
  if ((lang === 'css' || lang === 'scss' || lang === 'less') && !cssWorkerCtor) {
    void import('monaco-editor/esm/vs/language/css/css.worker?worker&inline')
      .then((m) => { cssWorkerCtor = m.default; })
      .catch(() => {});
  } else if ((lang === 'html' || lang === 'handlebars' || lang === 'razor') && !htmlWorkerCtor) {
    void import('monaco-editor/esm/vs/language/html/html.worker?worker&inline')
      .then((m) => { htmlWorkerCtor = m.default; })
      .catch(() => {});
  } else if ((lang === 'typescript' || lang === 'javascript') && !tsWorkerCtor) {
    void import('monaco-editor/esm/vs/language/typescript/ts.worker?worker&inline')
      .then((m) => { tsWorkerCtor = m.default; })
      .catch(() => {});
  }
}

const globalScope = self as typeof self & {
  MonacoEnvironment?: {
    getWorker: (moduleId: string, label: string) => Worker;
  };
};

if (!globalScope.MonacoEnvironment) {
  globalScope.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      if (label === 'json') return new jsonWorker();
      if ((label === 'css' || label === 'scss' || label === 'less') && cssWorkerCtor) return new cssWorkerCtor();
      if ((label === 'html' || label === 'handlebars' || label === 'razor') && htmlWorkerCtor) return new htmlWorkerCtor();
      if ((label === 'typescript' || label === 'javascript') && tsWorkerCtor) return new tsWorkerCtor();
      preloadLanguageWorker(label);
      return new editorWorker();
    },
  };
}

export function registerTurboMonacoThemes(monacoInstance: typeof monaco) {
  for (const def of THEME_DEFINITIONS) {
    const p = def.editor;
    const isLight = def.tone === 'light';
    const selectedFg = isLight ? '#0f172a' : '#ffffff';
    const hoverBg = isLight ? '#0000000f' : '#ffffff12';

    monacoInstance.editor.defineTheme(`turbo-theme-${def.id}`, {
      base: isLight ? 'vs' : 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: p.comment, fontStyle: 'italic' },
        { token: 'keyword', foreground: p.keyword },
        { token: 'keyword.control', foreground: p.keyword },
        { token: 'keyword.directive', foreground: p.keyword },
        { token: 'type', foreground: p.type },
        { token: 'type.identifier', foreground: p.type },
        { token: 'identifier', foreground: p.variable },
        { token: 'string', foreground: p.string },
        { token: 'string.escape', foreground: p.number },
        { token: 'number', foreground: p.number },
        { token: 'delimiter', foreground: p.foreground.replace('#', '') },
        { token: 'annotation', foreground: p.functionColor },
        { token: 'tag', foreground: p.keyword },
        { token: 'attribute.name', foreground: p.variable },
        { token: 'attribute.value', foreground: p.string },
      ],
      colors: {
        'editor.background': p.background,
        'editor.foreground': p.foreground,
        'editorLineNumber.foreground': p.lineNumber,
        'editorLineNumber.activeForeground': p.lineNumberActive,
        'editor.selectionBackground': p.selection,
        'editor.inactiveSelectionBackground': p.inactiveSelection,
        'editor.lineHighlightBackground': p.lineHighlight,
        'editorCursor.foreground': p.cursor,
        'editorWhitespace.foreground': p.widgetBorder,
        'editorIndentGuide.background1': p.widgetBorder,
        'editorIndentGuide.activeBackground1': p.lineNumber,
        'editorGutter.background': p.gutter,
        'editorWidget.background': p.widgetBg,
        'editorWidget.border': p.widgetBorder,
        'editorSuggestWidget.background': p.widgetBg,
        'editorSuggestWidget.border': p.widgetBorder,
        'editorSuggestWidget.foreground': p.foreground,
        'editorSuggestWidget.selectedBackground': p.suggestSelected,
        'editorSuggestWidget.selectedForeground': selectedFg,
        'editorSuggestWidget.selectedIconForeground': p.suggestHighlight,
        'editorSuggestWidget.highlightForeground': p.suggestHighlight,
        'editorSuggestWidget.focusHighlightForeground': p.suggestHighlight,
        'editorSuggestWidgetStatus.foreground': p.lineNumber,
        'editorHoverWidget.background': p.widgetBg,
        'editorHoverWidget.border': p.widgetBorder,
        'editorHoverWidget.foreground': p.foreground,
        'input.background': p.background,
        'input.foreground': p.foreground,
        'input.border': p.widgetBorder,
        'list.activeSelectionBackground': p.suggestSelected,
        'list.activeSelectionForeground': selectedFg,
        'list.inactiveSelectionBackground': p.suggestSelected,
        'list.focusBackground': p.suggestSelected,
        'list.focusForeground': selectedFg,
        'list.hoverBackground': hoverBg,
        'list.highlightForeground': p.suggestHighlight,
        'list.focusHighlightForeground': p.suggestHighlight,
      },
    });
  }
}

registerTurboMonacoThemes(monaco);

// Force @monaco-editor/react to use the locally bundled monaco-editor instead of cdn.jsdelivr.net
loader.config({ monaco });

export { monaco };
