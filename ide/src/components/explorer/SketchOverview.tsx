import React, { useEffect, useMemo, useState } from 'react';
import { Code2, Cpu, FolderOpen, Sparkles } from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { FileTreeItemData } from '../../types/editor';
import { useAppStore } from '../../stores/appStore';
import { FileLanguageIcon } from './FileLanguageIcon';

interface SketchOverviewProps { filePath: string; }
interface SketchFunction { name: string; file: string; line: number; }

function flatten(items: FileTreeItemData[], output: FileTreeItemData[] = []) {
  for (const item of items) item.isDirectory ? flatten(item.children || [], output) : output.push(item);
  return output;
}

export const SketchOverview: React.FC<SketchOverviewProps> = ({ filePath }) => {
  const { fileTree, projectName, boardConfig } = useProjectStore();
  const openFileFromDisk = useEditorStore((state) => state.openFileFromDisk);
  const setInoConverterModalOpen = useAppStore((state) => state.setInoConverterModalOpen);
  const files = useMemo(() => flatten(fileTree).filter((file) => /\.(ino|pde|cpp|c|h|hpp)$/i.test(file.name)), [fileTree]);
  const sketches = useMemo(() => files.filter((file) => /\.(ino|pde)$/i.test(file.name)), [files]);
  const [functions, setFunctions] = useState<SketchFunction[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadFunctions = async () => {
      const ide = (window as any).ideBackend;
      if (!ide?.fs?.readFile) return;
      const found: SketchFunction[] = [];
      for (const file of sketches) {
        const response = await ide.fs.readFile(file.path);
        if (!response?.success || typeof response.content !== 'string') continue;
        const lines = response.content.split(/\r?\n/);
        lines.forEach((line: string, index: number) => {
          const match = line.match(/^\s*(?:static\s+)?[\w:<>,*&\s]+\s+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{/);
          if (match && !['if', 'for', 'while', 'switch'].includes(match[1])) found.push({ name: match[1], file: file.path, line: index + 1 });
        });
      }
      if (!cancelled) setFunctions(found);
    };
    void loadFunctions();
    return () => { cancelled = true; };
  }, [sketches]);

  const primarySketch = sketches[0];
  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '28px 34px', color: 'var(--text-primary)', background: 'var(--bg-main)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}><Cpu size={24} color="#00bfa5" /><h1 style={{ margin: 0, fontSize: '22px' }}>Arduino Sketch Workspace</h1></div>
      <div style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '24px' }}>{projectName} · {boardConfig.board} · {files.length} related files</div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <button type="button" disabled={!primarySketch} onClick={() => primarySketch && void openFileFromDisk(primarySketch.path)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 12px', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-small)', background: 'var(--bg-sidebar)', color: 'var(--text-primary)', opacity: primarySketch ? 1 : 0.45, cursor: primarySketch ? 'pointer' : 'not-allowed' }}><Code2 size={15} color="#00bfa5" />Open main sketch</button>
        <button type="button" onClick={() => setInoConverterModalOpen(true, primarySketch?.path)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 12px', border: '1px solid rgba(0,191,165,.4)', borderRadius: 'var(--radius-small)', background: 'rgba(0,191,165,.12)', color: 'var(--text-primary)' }}><Sparkles size={15} color="#00bfa5" />Convert sketch</button>
      </div>
      <section style={{ marginBottom: '24px' }}><h2 style={{ fontSize: '12px', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: '8px' }}>SKETCH FILES</h2>{files.map((file) => <button key={file.path} type="button" onClick={() => void openFileFromDisk(file.path)} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '7px 8px', color: 'var(--text-primary)', textAlign: 'left', borderBottom: '1px solid var(--border-secondary)', minWidth: 0 }}><FileLanguageIcon fileName={file.name} size={15} /><span style={{ flexShrink: 0 }}>{file.name}</span><span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{file.path}</span></button>)}</section>
      <section><h2 style={{ fontSize: '12px', letterSpacing: '.08em', color: 'var(--text-muted)', marginBottom: '8px' }}>FUNCTIONS IN .INO FILES</h2>{functions.length ? functions.map((fn) => <button key={`${fn.file}:${fn.line}:${fn.name}`} type="button" onClick={async () => { await openFileFromDisk(fn.file); window.setTimeout(() => { window.dispatchEvent(new CustomEvent('editor:reveal-line', { detail: { line: fn.line, column: 1 } })); }, 60); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '7px 8px', color: 'var(--text-primary)', textAlign: 'left', minWidth: 0 }}><Code2 size={14} color="var(--accent-primary)" style={{ flexShrink: 0 }} /><span style={{ flexShrink: 0 }}>{fn.name}()</span><span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{fn.file}:{fn.line}</span></button>) : <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Open a sketch to inspect its functions.</div>}</section>
    </div>
  );
};
