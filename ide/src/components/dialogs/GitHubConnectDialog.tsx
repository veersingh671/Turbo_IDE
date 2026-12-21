import React, { useState, useEffect } from 'react';
import { useAppStore } from '../../stores/appStore';
import { useGitStore } from '../../stores/gitStore';
import { Button } from '../common/Button';
import {
  GitBranch,
  Github,
  DownloadCloud,
  Link2,
  Unlink,
  ExternalLink,
  Check,
  FolderOpen,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { notificationService } from '../../services/notificationService';

export const GitHubConnectDialog: React.FC = () => {
  const { gitModalOpen, setGitModalOpen, gitModalMode } = useAppStore();
  const {
    remoteUrl,
    branch,
    cloneProject,
    connectRemoteUrl,
    disconnectRemoteUrl,
    commitAndPush,
    refreshStatus,
    isCloning,
  } = useGitStore();

  const [activeTab, setActiveTab] = useState<'clone' | 'connect'>('clone');
  const [cloneUrl, setCloneUrl] = useState('');
  const [targetFolder, setTargetFolder] = useState('');
  const [connectUrl, setConnectUrl] = useState('');
  const [autoSyncOnConnect, setAutoSyncOnConnect] = useState(true);
  const [initialCommitMsg, setInitialCommitMsg] = useState('Initial commit & GitHub sync');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (gitModalOpen) {
      setActiveTab(gitModalMode || 'clone');
      if (remoteUrl) {
        setConnectUrl(remoteUrl);
      }
    }
  }, [gitModalOpen, gitModalMode, remoteUrl]);

  if (!gitModalOpen) return null;

  const handleClone = async () => {
    if (!cloneUrl.trim()) {
      notificationService.warning('Please enter a valid GitHub repository URL');
      return;
    }
    setIsSubmitting(true);
    try {
      const ok = await cloneProject(cloneUrl.trim(), targetFolder.trim() || undefined);
      if (ok) {
        setGitModalOpen(false);
        setCloneUrl('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConnect = async () => {
    if (!connectUrl.trim()) {
      notificationService.warning('Please enter a GitHub repository URL');
      return;
    }
    setIsSubmitting(true);
    try {
      const ok = await connectRemoteUrl(connectUrl.trim());
      if (ok) {
        if (autoSyncOnConnect) {
          notificationService.info('Staging, committing and pushing changes to GitHub...');
          await commitAndPush(initialCommitMsg);
        }
        await refreshStatus();
        setGitModalOpen(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDisconnect = async () => {
    setIsSubmitting(true);
    try {
      const ok = await disconnectRemoteUrl();
      if (ok) {
        setConnectUrl('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const openInBrowser = () => {
    if (remoteUrl) {
      const webUrl = remoteUrl.replace(/\.git$/i, '');
      window.open(webUrl, '_blank');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={() => setGitModalOpen(false)}
    >
      <div
        style={{
          width: '520px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.75)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '6px',
                backgroundColor: 'rgba(88, 166, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-bright)',
              }}
            >
              <Github size={20} />
            </div>
            <div>
              <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>
                GitHub Automation System
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Connect links, clone repositories, and sync source control
              </span>
            </div>
          </div>
          <button
            onClick={() => setGitModalOpen(false)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab selection */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px',
            backgroundColor: 'var(--bg-main)',
            borderRadius: 'var(--radius-small)',
            padding: '3px',
            border: '1px solid var(--border-secondary)',
          }}
        >
          <button
            onClick={() => setActiveTab('clone')}
            style={{
              flex: 1,
              padding: '7px 12px',
              border: 'none',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              backgroundColor: activeTab === 'clone' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'clone' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
              transition: 'all 150ms ease',
            }}
          >
            <DownloadCloud size={14} />
            Clone from GitHub Link
          </button>
          <button
            onClick={() => setActiveTab('connect')}
            style={{
              flex: 1,
              padding: '7px 12px',
              border: 'none',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              backgroundColor: activeTab === 'connect' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'connect' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
              transition: 'all 150ms ease',
            }}
          >
            <Link2 size={14} />
            Connect Current Workspace
          </button>
        </div>

        {/* TAB 1: CLONE NEW PROJECT */}
        {activeTab === 'clone' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                GitHub Repository URL
              </label>
              <input
                type="text"
                placeholder="https://github.com/username/project.git"
                value={cloneUrl}
                onChange={(e) => setCloneUrl(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 'var(--radius-small)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  outline: 'none',
                }}
              />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                Paste HTTPS or SSH URL. The project will be automatically imported and set up.
              </span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                Target Directory (Optional)
              </label>
              <input
                type="text"
                placeholder="Leave blank to clone in parent directory with repo name"
                value={targetFolder}
                onChange={(e) => setTargetFolder(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 'var(--radius-small)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  outline: 'none',
                }}
              />
            </div>

            <div
              style={{
                backgroundColor: 'rgba(88, 166, 255, 0.08)',
                border: '1px solid rgba(88, 166, 255, 0.2)',
                borderRadius: 'var(--radius-small)',
                padding: '10px 12px',
                fontSize: '12px',
                color: 'var(--text-secondary)',
                display: 'flex',
                gap: '8px',
                alignItems: 'flex-start',
              }}
            >
              <AlertCircle size={15} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Automatic Setup:</strong> Clones branch, resolves PlatformIO configuration, links Git origin, and refreshes the Source Control & Commit section instantly.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
              <Button variant="secondary" onClick={() => setGitModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                icon={isCloning || isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <DownloadCloud size={14} />}
                onClick={handleClone}
                disabled={isCloning || isSubmitting || !cloneUrl.trim()}
              >
                {isCloning || isSubmitting ? 'Cloning Repository...' : 'Clone & Open Project'}
              </Button>
            </div>
          </div>
        )}

        {/* TAB 2: CONNECT CURRENT WORKSPACE */}
        {activeTab === 'connect' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Current Remote Status */}
            {remoteUrl ? (
              <div
                style={{
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: 'var(--radius-small)',
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                  <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                  <div style={{ overflow: 'hidden' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>Connected Remote:</span>
                    <span style={{ fontSize: '12px', color: 'var(--accent-bright)', fontWeight: 600, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', display: 'block' }}>
                      {remoteUrl}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={openInBrowser}
                    title="Open in GitHub browser"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 8px',
                      backgroundColor: 'var(--bg-hover)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: '4px',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      fontSize: '11px',
                      flexShrink: 0,
                    }}
                  >
                    <ExternalLink size={12} />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisconnect()}
                    disabled={isSubmitting}
                    title="Disconnect remote origin (keeps local files and history)"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 8px',
                      backgroundColor: 'rgba(248, 81, 73, 0.12)',
                      border: '1px solid rgba(248, 81, 73, 0.35)',
                      borderRadius: '4px',
                      color: 'var(--error)',
                      cursor: isSubmitting ? 'wait' : 'pointer',
                      fontSize: '11px',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    <Unlink size={12} />
                    Disconnect
                  </button>
                </div>
              </div>
            ) : null}

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, marginBottom: '6px', color: 'var(--text-secondary)' }}>
                GitHub Remote Link
              </label>
              <input
                type="text"
                placeholder="https://github.com/username/IOT_BOX.git"
                value={connectUrl}
                onChange={(e) => setConnectUrl(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 'var(--radius-small)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  outline: 'none',
                }}
              />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                Set or update the remote origin to automatically link this workspace with GitHub.
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoSyncOnConnect}
                  onChange={(e) => setAutoSyncOnConnect(e.target.checked)}
                />
                <span>Automatically commit and push existing files to GitHub on connect</span>
              </label>

              {autoSyncOnConnect && (
                <input
                  type="text"
                  placeholder="Commit message"
                  value={initialCommitMsg}
                  onChange={(e) => setInitialCommitMsg(e.target.value)}
                  style={{
                    padding: '6px 8px',
                    backgroundColor: 'var(--bg-main)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: 'var(--radius-small)',
                    color: 'var(--text-primary)',
                    fontSize: '11px',
                    outline: 'none',
                    marginLeft: '22px',
                    width: 'calc(100% - 22px)',
                  }}
                />
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
              <Button variant="secondary" onClick={() => setGitModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                icon={isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
                onClick={handleConnect}
                disabled={isSubmitting || !connectUrl.trim()}
              >
                {isSubmitting ? 'Connecting...' : remoteUrl ? 'Update Remote Link' : 'Connect to GitHub'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
