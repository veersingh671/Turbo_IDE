import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Cpu, FolderOpen } from 'lucide-react';
import { FileTreeItemData } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';
import { FileLanguageIcon } from './FileLanguageIcon';
import { flattenFileTree } from '../../utils/fileLanguage';

interface SketchSectionProps {
  fileTree: FileTreeItemData[];
}

const SKETCH_EXTENSIONS = new Set(['ino', 'pde']);

export const SketchSection: React.FC<SketchSectionProps> = ({ fileTree }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { activeFilePath, openFile, openFileFromDisk } = useEditorStore();

  const sketchFiles = useMemo(
    () =>
      flattenFileTree(fileTree).filter((file) =>
        SKETCH_EXTENSIONS.has(file.name.split('.').pop()?.toLowerCase() || '')
      ),
    [fileTree]
  );

  if (sketchFiles.length === 0) return null;

  const openOverview = () => {
    openFile({
      path: 'virtual://sketch-overview',
      name: 'Sketch Overview',
      language: 'plaintext',
      content: '',
      isPinned: true,
    });
  };

  return (
    <div className="explorer-section sketch-section">
      <button
        type="button"
        className="explorer-accordion-header"
        onClick={() => setIsOpen((value) => !value)}
        aria-expanded={isOpen}
      >
        {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <Cpu size={13} color="var(--accent-bright)" />
        <span className="explorer-accordion-title">ARDUINO SKETCHES</span>
        <span className="explorer-section-badge">{sketchFiles.length}</span>
      </button>

      {isOpen && (
        <div className="explorer-accordion-body">
          <button
            type="button"
            className={`explorer-flat-row ${activeFilePath === 'virtual://sketch-overview' ? 'is-selected' : ''}`}
            onClick={openOverview}
            title="Open Arduino Sketch overview"
            style={{ paddingLeft: '22px' }}
          >
            <FolderOpen size={15} color="var(--accent-bright)" />
            <span className="explorer-row-label">Sketch Workspace Overview</span>
            <span className="explorer-section-badge">{sketchFiles.length}</span>
          </button>

          {sketchFiles.map((file) => {
            const parent = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '';
            const isSelected = activeFilePath === file.path;
            return (
              <button
                key={file.path}
                type="button"
                className={`explorer-flat-row ${isSelected ? 'is-selected' : ''}`}
                onClick={() => void openFileFromDisk(file.path)}
                title={file.path}
                style={{ paddingLeft: '28px' }}
              >
                <FileLanguageIcon fileName={file.name} size={15} />
                <span className="explorer-row-label">{file.name}</span>
                {parent && <span className="explorer-row-hint">{parent}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
