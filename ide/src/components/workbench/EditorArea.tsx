import React, { Suspense, lazy } from 'react';
import { EditorTabs } from '../editor/EditorTabs';
import { WelcomeView } from '../editor/WelcomeView';
import { useEditorStore } from '../../stores/editorStore';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { usePanelStore } from '../../stores/panelStore';
import { doesProblemMatchFile } from '../../utils/buildFailureExplainer';
import { AlertCircle, AlertTriangle, ChevronRight, Cpu, HardDrive, Sparkles } from 'lucide-react';
import { FileLanguageIcon } from '../explorer/FileLanguageIcon';
import { writeClipboardText } from '../../utils/clipboard';

const CodeEditor = lazy(() => import('../editor/CodeEditor').then((m) => ({ default: m.CodeEditor })));
const SketchOverview = lazy(() => import('../explorer/SketchOverview').then((m) => ({ default: m.SketchOverview })));

export const EditorArea: React.FC = () => {
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const problems = useEditorStore((s) => s.problems);
  const setInoConverterModalOpen = useAppStore((s) => s.setInoConverterModalOpen);
  const setBottomPanelVisible = useAppStore((s) => s.setBottomPanelVisible);
  const projectPath = useProjectStore((s) => s.projectPath);
  const buildProgress = useProjectStore((s) => s.buildProgress);
  const setActiveTab = usePanelStore((s) => s.setActiveTab);

  const parts = activeFilePath ? activeFilePath.replace(/\\/g, '/').split('/').filter(Boolean) : [];
  const isIno = activeFilePath ? /\.ino$/i.test(activeFilePath) : false;
  const isSketchOverview = activeFilePath === 'virtual://sketch-overview';

  const fileProblems = activeFilePath
    ? problems.filter((p) => doesProblemMatchFile(p.file, activeFilePath, projectPath))
    : [];
  const fileErrors = fileProblems.filter((p) => p.severity === 'error').length;
  const fileWarnings = fileProblems.filter((p) => p.severity === 'warning').length;

  const ramPct =
    buildProgress.ramUsageBytes && buildProgress.ramMaxBytes
      ? Math.min(100, Math.round((buildProgress.ramUsageBytes / buildProgress.ramMaxBytes) * 100))
      : null;
  const flashPct =
    buildProgress.flashUsageBytes && buildProgress.flashMaxBytes
      ? Math.min(100, Math.round((buildProgress.flashUsageBytes / buildProgress.flashMaxBytes) * 100))
      : null;

  return (
    <div
      className="editor-surface"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-main)',
        overflow: 'hidden',
      }}
    >
      <EditorTabs />

      {isIno && !isSketchOverview && (
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-secondary) 12%, transparent)',
            borderBottom: '1px solid color-mix(in srgb, var(--accent-secondary) 28%, transparent)',
            padding: '8px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '13px',
            color: 'var(--text-primary)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <Sparkles size={16} style={{ color: 'var(--accent-secondary)', flexShrink: 0 }} />
            <span>
              <strong>Arduino Sketch (.ino) detected:</strong> Convert to auto-resolve libraries, generate C++ headers, and compile.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setInoConverterModalOpen(true, activeFilePath || undefined)}
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--on-accent, #ffffff)',
              border: 'none',
              borderRadius: '7px',
              padding: '5px 14px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            <Cpu size={14} />
            Convert Sketch &amp; Add Libraries
          </button>
        </div>
      )}

      {activeFilePath && !isSketchOverview && (
        <div className="editor-telemetry-strip">
          <div className="editor-breadcrumbs">
            {parts.map((part, index) => (
              <React.Fragment key={`${part}-${index}`}>
                {index > 0 && <ChevronRight size={12} strokeWidth={1.6} style={{ opacity: 0.55 }} />}
                {index === parts.length - 1 ? (
                  <button
                    type="button"
                    className="editor-breadcrumb-file"
                    title="Click to copy file path"
                    onClick={() => void writeClipboardText(activeFilePath || '')}
                  >
                    <FileLanguageIcon fileName={part} size={13.5} />
                    {part}
                  </button>
                ) : (
                  <span className="editor-breadcrumb-dir">{part}</span>
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="editor-telemetry-pills">
            {(fileErrors > 0 || fileWarnings > 0) && (
              <button
                type="button"
                className={`editor-telemetry-pill ${fileErrors > 0 ? 'is-error' : 'is-warning'}`}
                onClick={() => {
                  setActiveTab('problems');
                  setBottomPanelVisible(true);
                }}
                title="View problems for this file"
              >
                {fileErrors > 0 ? <AlertCircle size={12} /> : <AlertTriangle size={12} />}
                <span>
                  {fileErrors > 0 ? `${fileErrors} error${fileErrors > 1 ? 's' : ''}` : ''}
                  {fileErrors > 0 && fileWarnings > 0 ? ' · ' : ''}
                  {fileWarnings > 0 ? `${fileWarnings} warn` : ''}
                </span>
              </button>
            )}

            {ramPct !== null && (
              <button
                type="button"
                className="editor-telemetry-pill"
                onClick={() => {
                  setActiveTab('build');
                  setBottomPanelVisible(true);
                }}
                title={`RAM Usage: ${ramPct}%`}
              >
                <Cpu size={11.5} style={{ color: 'var(--accent-secondary)' }} />
                <span>RAM {ramPct}%</span>
                <span className="editor-mini-meter">
                  <span style={{ width: `${ramPct}%`, background: 'var(--accent-secondary)' }} />
                </span>
              </button>
            )}

            {flashPct !== null && (
              <button
                type="button"
                className="editor-telemetry-pill"
                onClick={() => {
                  setActiveTab('build');
                  setBottomPanelVisible(true);
                }}
                title={`Flash Usage: ${flashPct}%`}
              >
                <HardDrive size={11.5} style={{ color: 'var(--accent-bright)' }} />
                <span>Flash {flashPct}%</span>
                <span className="editor-mini-meter">
                  <span style={{ width: `${flashPct}%`, background: 'var(--accent-bright)' }} />
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {!activeFilePath ? (
          <WelcomeView />
        ) : (
          <Suspense
            fallback={
              <div style={{ padding: '16px', color: 'var(--text-muted)', fontSize: '12px' }}>
                Loading workspace editor...
              </div>
            }
          >
            {isSketchOverview ? <SketchOverview filePath={activeFilePath} /> : <CodeEditor />}
          </Suspense>
        )}
      </div>
    </div>
  );
};
