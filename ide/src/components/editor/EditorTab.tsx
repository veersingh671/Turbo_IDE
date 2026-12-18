import React from 'react';
import { X, Circle } from 'lucide-react';
import { EditorFile } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { doesProblemMatchFile } from '../../utils/buildFailureExplainer';
import { FileLanguageIcon } from '../explorer/FileLanguageIcon';

interface EditorTabProps {
  file: EditorFile;
  isActive: boolean;
}

export const EditorTab: React.FC<EditorTabProps> = ({ file, isActive }) => {
  const setActiveFile = useEditorStore((s) => s.setActiveFile);
  const closeFile = useEditorStore((s) => s.closeFile);
  const problems = useEditorStore((s) => s.problems);
  const projectPath = useProjectStore((s) => s.projectPath);
  const fileProblems = problems.filter((p) => doesProblemMatchFile(p.file, file.path, projectPath));
  const errorCount = fileProblems.filter((p) => p.severity === 'error').length;
  const warningCount = fileProblems.filter((p) => p.severity === 'warning').length;

  return (
    <div
      title={file.path}
      onClick={() => setActiveFile(file.path)}
      onMouseDown={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          closeFile(file.path);
        }
      }}
      className={`editor-tab-item transition-fast ${isActive ? 'is-active' : ''} ${
        errorCount > 0 ? 'has-error' : warningCount > 0 ? 'has-warning' : ''
      }`}
    >
      <FileLanguageIcon fileName={file.name} size={14.5} />
      <span className="editor-tab-name">{file.name}</span>
      {errorCount > 0 ? (
        <span
          title={`${errorCount} compiler error${errorCount > 1 ? 's' : ''}`}
          className="editor-tab-badge is-error"
        >
          {errorCount}
        </span>
      ) : warningCount > 0 ? (
        <span
          title={`${warningCount} warning${warningCount > 1 ? 's' : ''}`}
          className="editor-tab-badge is-warning"
        >
          {warningCount}
        </span>
      ) : null}

      <button
        type="button"
        aria-label={`Close ${file.name}`}
        className="editor-tab-close"
        onClick={(e) => {
          e.stopPropagation();
          closeFile(file.path);
        }}
      >
        {file.isDirty ? (
          <Circle size={8} fill="var(--accent-bright)" color="var(--accent-bright)" />
        ) : (
          <X size={13} />
        )}
      </button>
    </div>
  );
};
