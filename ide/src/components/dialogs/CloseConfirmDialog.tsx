import React, { useEffect, useState } from 'react';
import { AlertTriangle, FileWarning, Save, Trash2, X } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useEditorStore } from '../../stores/editorStore';
import { notificationService } from '../../services/notificationService';
import { Button } from '../common/Button';

export const CloseConfirmDialog: React.FC = () => {
  const closeConfirmModalOpen = useAppStore((s) => s.closeConfirmModalOpen);
  const setCloseConfirmModalOpen = useAppStore((s) => s.setCloseConfirmModalOpen);
  const openFiles = useEditorStore((s) => s.openFiles);
  const saveAll = useEditorStore((s) => s.saveAll);
  const clearAllAutoSaveTimers = useEditorStore((s) => s.clearAllAutoSaveTimers);

  const [isSaving, setIsSaving] = useState(false);

  const dirtyFiles = openFiles.filter((f) => f.isDirty);

  useEffect(() => {
    if (!closeConfirmModalOpen) {
      setIsSaving(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        e.preventDefault();
        setCloseConfirmModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeConfirmModalOpen, isSaving, setCloseConfirmModalOpen]);

  if (!closeConfirmModalOpen) return null;

  const confirmExit = () => {
    setCloseConfirmModalOpen(false);
    (window as any).ideBackend?.confirmWindowClose?.();
  };

  const handleSaveAndExit = async () => {
    setIsSaving(true);
    clearAllAutoSaveTimers();
    try {
      const saved = await saveAll();
      if (saved) {
        confirmExit();
      } else {
        setIsSaving(false);
        notificationService.error('Could not save one or more modified files. Exit cancelled.');
      }
    } catch (error) {
      setIsSaving(false);
      notificationService.error(
        error instanceof Error ? error.message : 'Failed to save changes before exiting.'
      );
    }
  };

  const handleDiscardAndExit = () => {
    clearAllAutoSaveTimers();
    confirmExit();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.64)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10050,
      }}
      onClick={() => {
        if (!isSaving) setCloseConfirmModalOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-confirm-title"
        style={{
          width: '490px',
          maxWidth: 'calc(100vw - 28px)',
          maxHeight: '85vh',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 16px 48px rgba(0, 0, 0, 0.65)',
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'color-mix(in srgb, var(--warning) 16%, var(--bg-main))',
                border: '1px solid color-mix(in srgb, var(--warning) 40%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={20} color="var(--warning)" />
            </div>
            <div>
              <h3
                id="close-confirm-title"
                style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}
              >
                Unsaved Changes Before Exit
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                {dirtyFiles.length === 1
                  ? '1 file has unsaved changes. Save before closing Turbo IDE?'
                  : `${dirtyFiles.length} files have unsaved changes. Save before closing Turbo IDE?`}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Cancel exit"
            disabled={isSaving}
            onClick={() => setCloseConfirmModalOpen(false)}
            style={{ color: 'var(--text-muted)', padding: '4px', cursor: isSaving ? 'not-allowed' : 'pointer' }}
          >
            <X size={16} />
          </button>
        </div>

        {dirtyFiles.length > 0 && (
          <div
            style={{
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: 'var(--radius-small)',
              padding: '8px 10px',
              maxHeight: '160px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {dirtyFiles.map((file) => (
              <div
                key={file.path}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  fontSize: '12.5px',
                  color: 'var(--text-primary)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                  <FileWarning size={14} color="var(--warning)" style={{ flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{file.name}</span>
                  <span
                    style={{
                      color: 'var(--text-muted)',
                      fontSize: '11.5px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={file.path}
                  >
                    {file.path}
                  </span>
                </span>
                <span
                  style={{
                    fontSize: '10.5px',
                    color: 'var(--warning)',
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  Unsaved
                </span>
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            gap: '8px',
            marginTop: '4px',
          }}
        >
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={() => setCloseConfirmModalOpen(false)}
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={isSaving}
            icon={<Trash2 size={14} />}
            onClick={handleDiscardAndExit}
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            Discard Changes &amp; Exit
          </Button>
          <Button
            variant="primary"
            loading={isSaving}
            icon={<Save size={14} />}
            onClick={() => void handleSaveAndExit()}
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            Save Changes &amp; Exit
          </Button>
        </div>
      </div>
    </div>
  );
};
