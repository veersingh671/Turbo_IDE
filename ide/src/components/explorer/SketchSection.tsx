import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Cpu, FileCode2, FolderOpen } from 'lucide-react';
import { FileTreeItemData } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';

interface SketchSectionProps {
  fileTree: FileTreeItemData[];
}

const SKETCH_EXTENSIONS = new Set(['ino', 'pde', 'cpp', 'c', 'h', 'hpp']);

function flatten(items: FileTreeItemData[], output: FileTreeItemData[] = []) {
  for (const item of items) {
    if (item.isDirectory) flatten(item.children || [], output);
    else output.push(item);
  }
  return output;
}

export const SketchSection: React.FC<SketchSectionProps> = ({ fileTree }) => {
  const [isOpen, setIsOpen] = useState(true);
  const openFile = useEditorStore((state) => state.openFile);
  const openFileFromDisk = useEditorStore((state) => state.openFileFromDisk);
  const sketchFiles = useMemo(
    () => flatten(fileTree).filter((file) => SKETCH_EXTENSIONS.has(file.name.split('.').pop()?.toLowerCase() || '')),
    [fileTree]
  );
  const inoFiles = sketchFiles.filter((file) => /\.(ino|pde)$/i.test(file.name));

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
    <div className="explorer-section sketch-section" style={{ borderTop: '1px solid var(--border-secondary)' }}>
      <div style={{ height: '24px', display: 'flex', alignItems: 'center', gap: '4px', padding: '0 6px', fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
        <button type="button" onClick={() => setIsOpen((value) => !value)} aria-label={isOpen ? 'Collapse Arduino sketches' : 'Expand Arduino sketches'} style={{ display: 'inline-flex', padding: 0, color: 'inherit' }}>
          {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <Cpu size={13} color="#00bfa5" />
        <span>ARDUINO SKETCHES</span>
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '10px', fontWeight: 400 }}>{inoFiles.length} sketch{inoFiles.length === 1 ? '' : 'es'}</span>
      </div>
      {isOpen && <>
        <button type="button" onClick={openOverview} title="Open Arduino Sketch overview" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '6px', minHeight: '24px', padding: '2px 8px 2px 22px', color: 'var(--text-primary)', textAlign: 'left', fontSize: '12px' }}>
          <FolderOpen size={15} color="#00bfa5" />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Sketch Workspace</span>
          <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '10px' }}>{sketchFiles.length}</span>
        </button>
        {sketchFiles.map((file) => (
          <button key={file.path} type="button" onClick={() => void openFileFromDisk(file.path)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '6px', minHeight: '22px', padding: '2px 8px 2px 40px', color: 'var(--text-secondary)', textAlign: 'left', fontSize: '12px' }}>
            <FileCode2 size={14} color={/\.(ino|pde)$/i.test(file.name) ? '#00bfa5' : 'var(--text-muted)'} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
          </button>
        ))}
      </>}
    </div>
  );
};
