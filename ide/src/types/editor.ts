export interface EditorFile {
  path: string;
  name: string;
  content: string;
  isDirty: boolean;
  language: string;
  isPinned?: boolean;
  isPlaceholder?: boolean;
}

export interface CursorPosition {
  lineNumber: number;
  column: number;
}

export interface ProblemItem {
  id: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  file: string;
  line: number;
  column: number;
  source?: string;
}

export interface FileTreeItemData {
  name: string;
  path: string;
  isDirectory: boolean;
  hasChildren?: boolean;
  isLazy?: boolean;
  children?: FileTreeItemData[];
}
