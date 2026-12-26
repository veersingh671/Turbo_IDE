import React, { useState, useEffect } from 'react';
import {
  Github,
  GitBranch,
  Check,
  RefreshCw,
  FileCode,
  UploadCloud,
  DownloadCloud,
  Plus,
  Minus,
  RotateCcw,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Clock,
  Link2,
  Unlink,
  FolderGit2,
  Send,
  GitPullRequest,
  Tag,
  CircleDot,
  Copy,
  Terminal,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '../common/Button';
import { useGitStore } from '../../stores/gitStore';
import { useAppStore } from '../../stores/appStore';
import { notificationService } from '../../services/notificationService';
import { GitFileChange } from '../../types/git';
import { FileLanguageIcon } from './FileLanguageIcon';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { writeClipboardText } from '../../utils/clipboard';

export const GitView: React.FC = () => {
  const {
    isRepo,
    branch,
    remoteUrl,
    ahead,
    behind,
    staged,
    unstaged,
    untracked,
    clean,
    commits,
    branches,
    isLoading,
    isPushing,
    isPulling,
    isCloning,
    commitMessage,
    setCommitMessage,
    refreshStatus,
    stageFiles,
    stageAll,
    unstageFiles,
    unstageAll,
    discardFiles,
    commit,
    commitAndPush,
    push,
    pull,
    fetch,
    switchBranch,
    connectRemoteUrl,
    disconnectRemoteUrl,
    cloneProject,
  } = useGitStore();

  const { setGitModalOpen } = useAppStore();

  // Accordion section states
  const [stagedOpen, setStagedOpen] = useState(true);
  const [changesOpen, setChangesOpen] = useState(true);
  const [quickLinkOpen, setQuickLinkOpen] = useState(false);
  const [githubToolsOpen, setGithubToolsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Quick inline link input
  const [quickUrl, setQuickUrl] = useState('');
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const [newBranchInput, setNewBranchInput] = useState('');
  const [showNewBranchInput, setShowNewBranchInput] = useState(false);

  // Initial load
  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      commit();
    }
  };

  const getRepoDisplayName = () => {
    if (!remoteUrl) return null;
    const cleanUrl = remoteUrl.replace(/\.git$/i, '');
    const parts = cleanUrl.split('/');
    if (parts.length >= 2) {
      return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
    }
    return parts[parts.length - 1];
  };

  const getBaseWebUrl = () => {
    if (!remoteUrl) return null;
    return remoteUrl.replace(/\.git$/i, '');
  };

  const openRemotePage = (subpath: string = '') => {
    const base = getBaseWebUrl();
    if (base) {
      window.open(subpath ? `${base}/${subpath}` : base, '_blank');
    } else {
      setGitModalOpen(true, 'connect');
    }
  };

  const copyCloneUrl = () => {
    if (remoteUrl) {
      void writeClipboardText(remoteUrl).then((ok) => {
        if (ok) notificationService.success('Copied GitHub clone link to clipboard!');
        else notificationService.error('Could not copy GitHub clone link');
      });
    }
  };

  const handleQuickConnect = async () => {
    if (!quickUrl.trim()) {
      notificationService.warning('Please enter a GitHub repository URL');
      return;
    }
    const ok = await connectRemoteUrl(quickUrl.trim());
    if (ok) {
      setQuickUrl('');
      setQuickLinkOpen(false);
    }
  };

  const handleQuickClone = async () => {
    if (!quickUrl.trim()) {
      notificationService.warning('Please enter a GitHub repository URL');
      return;
    }
    const ok = await cloneProject(quickUrl.trim());
    if (ok) {
      setQuickUrl('');
      setQuickLinkOpen(false);
    }
  };

  const handleDisconnect = async () => {
    if (isDisconnecting) return;
    setIsDisconnecting(true);
    try {
      const ok = await disconnectRemoteUrl();
      if (ok) {
        setQuickUrl('');
        setQuickLinkOpen(false);
      }
    } finally {
      setIsDisconnecting(false);
    }
  };

  const handleCreateBranch = async () => {
    if (!newBranchInput.trim()) return;
    const ok = await switchBranch(newBranchInput.trim(), true);
    if (ok) {
      setNewBranchInput('');
      setShowNewBranchInput(false);
      setBranchDropdownOpen(false);
    }
  };

  const allWorkingChanges: GitFileChange[] = [...unstaged, ...untracked];
  const totalUncommitted = staged.length + allWorkingChanges.length;

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader
        title="SOURCE CONTROL"
        badge={totalUncommitted > 0 ? totalUncommitted : undefined}
        actions={
          <>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => refreshStatus()}
              title="Refresh Git status"
            >
              <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => setGitModalOpen(true, remoteUrl ? 'connect' : 'clone')}
              title={remoteUrl ? 'Manage connected repository or clone' : 'Connect or Clone via GitHub Link Dialog'}
            >
              <Link2 size={13} />
            </button>
            {remoteUrl && (
              <>
                <button
                  type="button"
                  className="sidebar-icon-action"
                  onClick={() => openRemotePage('')}
                  title="Open repository on GitHub.com"
                >
                  <ExternalLink size={13} />
                </button>
                <button
                  type="button"
                  className="sidebar-icon-action"
                  disabled={isDisconnecting}
                  onClick={() => void handleDisconnect()}
                  title="Disconnect remote repository (origin)"
                >
                  <Unlink size={13} color="var(--error)" />
                </button>
              </>
            )}
          </>
        }
      />
      <div className="sidebar-panel-scroll">

      {/* ========================================================= */}
      {/* 2. REPOSITORY STATUS & QUICK LINK CARD */}
      {/* ========================================================= */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-panel)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {/* Connected Repository Pill */}
        {remoteUrl ? (
          <>
            <div
              style={{
                backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '6px',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  minWidth: 0,
                  flex: 1,
                  overflow: 'hidden',
                  cursor: 'pointer',
                }}
                onClick={() => openRemotePage('')}
                title={`Connected to ${remoteUrl}`}
              >
                <div
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--success)',
                    boxShadow: '0 0 6px rgba(46, 160, 67, 0.8)',
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {getRepoDisplayName()}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                <button
                  onClick={copyCloneUrl}
                  title="Copy GitHub Link"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                >
                  <Copy size={11} />
                </button>
                <button
                  onClick={() => setQuickLinkOpen(!quickLinkOpen)}
                  title="Change GitHub Link"
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '10px',
                    color: 'var(--accent-bright)',
                    cursor: 'pointer',
                    padding: '1px 3px',
                    fontWeight: 500,
                  }}
                >
                  {quickLinkOpen ? 'Close' : 'Link...'}
                </button>
                <button
                  type="button"
                  disabled={isDisconnecting}
                  onClick={() => void handleDisconnect()}
                  title="Disconnect repository remote (keeps local files and history)"
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '10px',
                    color: 'var(--error)',
                    cursor: isDisconnecting ? 'wait' : 'pointer',
                    padding: '1px 3px',
                    fontWeight: 500,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                  }}
                >
                  <Unlink size={10} />
                  <span>{isDisconnecting ? '...' : 'Disconnect'}</span>
                </button>
              </div>
            </div>

            {/* Branch Selector & Sync Counters */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' }}>
              {/* Branch Dropdown */}
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => setBranchDropdownOpen(!branchDropdownOpen)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    backgroundColor: 'var(--bg-hover)',
                    border: '1px solid var(--border-primary)',
                    borderRadius: '4px',
                    padding: '3px 6px',
                    color: 'var(--text-primary)',
                    fontSize: '11px',
                    cursor: 'pointer',
                  }}
                >
                  <GitBranch size={11} color="var(--accent-primary)" />
                  <span style={{ fontWeight: 600 }}>{branch}</span>
                  <ChevronDown size={11} color="var(--text-muted)" />
                </button>

                {branchDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      marginTop: '4px',
                      width: '210px',
                      maxWidth: 'calc(100vw - 40px)',
                      maxHeight: '240px',
                      overflowY: 'auto',
                      backgroundColor: 'var(--bg-sidebar)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 'var(--radius-small)',
                      boxShadow: '0 6px 18px rgba(0,0,0,0.6)',
                      zIndex: 200,
                      padding: '4px',
                    }}
                  >
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', padding: '4px 6px', fontWeight: 600 }}>
                      SWITCH BRANCH
                    </div>
                    {branches.map((b) => (
                      <div
                        key={b}
                        onClick={() => {
                          switchBranch(b);
                          setBranchDropdownOpen(false);
                        }}
                        style={{
                          padding: '4px 8px',
                          fontSize: '11px',
                          borderRadius: '3px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: b === branch ? 'var(--bg-selected)' : 'transparent',
                          color: b === branch ? 'var(--accent-primary)' : 'var(--text-primary)',
                        }}
                        onMouseEnter={(e) => {
                          if (b !== branch) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                        }}
                        onMouseLeave={(e) => {
                          if (b !== branch) e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <span>{b}</span>
                        {b === branch && <Check size={11} />}
                      </div>
                    ))}

                    <div style={{ borderTop: '1px solid var(--border-secondary)', marginTop: '4px', paddingTop: '4px' }}>
                      {showNewBranchInput ? (
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          <input
                            type="text"
                            placeholder="Branch name"
                            value={newBranchInput}
                            onChange={(e) => setNewBranchInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleCreateBranch()}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              fontSize: '11px',
                              padding: '2px 4px',
                              height: '24px',
                              backgroundColor: 'var(--bg-main)',
                              border: '1px solid var(--border-primary)',
                              borderRadius: '2px',
                              color: 'var(--text-primary)',
                            }}
                            autoFocus
                          />
                          <button
                            onClick={handleCreateBranch}
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              border: 'none',
                              color: 'var(--on-accent, #ffffff)',
                              borderRadius: '2px',
                              padding: '2px 6px',
                              fontSize: '10px',
                              cursor: 'pointer',
                            }}
                          >
                            Add
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() => setShowNewBranchInput(true)}
                          style={{
                            padding: '4px 6px',
                            fontSize: '11px',
                            color: 'var(--accent-bright)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Plus size={11} />
                          <span>Create new branch...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Status indicators */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                <span
                  style={{
                    color: ahead > 0 ? 'var(--accent-primary)' : 'var(--text-muted)',
                    fontWeight: ahead > 0 ? 600 : 400,
                  }}
                  title={`${ahead} commits ahead of GitHub remote`}
                >
                  ↑ {ahead}
                </span>
                <span
                  style={{
                    color: behind > 0 ? 'var(--warning)' : 'var(--text-muted)',
                    fontWeight: behind > 0 ? 600 : 400,
                  }}
                  title={`${behind} commits behind GitHub remote`}
                >
                  ↓ {behind}
                </span>
              </div>
            </div>
          </div>

          {/* COMMIT DELIVERY STATUS BANNER */}
          <div
            style={{
              backgroundColor: isPushing
                ? 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                : ahead > 0
                ? 'color-mix(in srgb, var(--warning) 10%, transparent)'
                : 'color-mix(in srgb, var(--success) 10%, transparent)',
              border: isPushing
                ? '1px solid color-mix(in srgb, var(--accent-primary) 35%, transparent)'
                : ahead > 0
                ? '1px solid color-mix(in srgb, var(--warning) 35%, transparent)'
                : '1px solid color-mix(in srgb, var(--success) 35%, transparent)',
              borderRadius: '6px',
              padding: '8px 10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isPushing ? (
                <RefreshCw size={15} color="var(--accent-primary)" className="animate-spin" />
              ) : ahead > 0 ? (
                <Clock size={15} color="var(--warning)" />
              ) : (
                <CheckCircle2 size={15} color="var(--success)" />
              )}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: isPushing ? 'var(--accent-primary)' : ahead > 0 ? 'var(--warning)' : 'var(--success)',
                    }}
                  >
                    {isPushing
                      ? 'DELIVERING TO GITHUB...'
                      : ahead > 0
                      ? `PENDING DELIVERY (${ahead} unpushed)`
                      : 'DELIVERED TO GITHUB'}
                  </span>
                </div>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block' }}>
                  {isPushing
                    ? `Pushing commits to origin/${branch}...`
                    : ahead > 0
                    ? `${ahead} commit${ahead > 1 ? 's' : ''} not yet delivered to origin/${branch}`
                    : `All commits delivered to origin/${branch} • Synced`}
                </span>
              </div>
            </div>

            {ahead > 0 && !isPushing && (
              <button
                onClick={() => push()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 8px',
                  backgroundColor: 'var(--accent-primary)',
                  border: 'none',
                  borderRadius: '4px',
                  color: 'var(--on-accent, #ffffff)',
                  fontSize: '10px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                title="Deliver pending commits to GitHub now"
              >
                <UploadCloud size={12} />
                <span>Deliver Now</span>
              </button>
            )}
          </div>
        </>
      ) : (
          /* Not Connected Warning Card */
          <div
            style={{
              backgroundColor: 'rgba(234, 179, 8, 0.08)',
              border: '1px solid rgba(234, 179, 8, 0.25)',
              borderRadius: '6px',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={14} color="var(--warning)" />
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)' }}>
                No GitHub Repository Linked
              </span>
            </div>
            <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
              Paste a GitHub link below to connect this workspace or clone a new project.
            </p>
          </div>
        )}

        {/* Quick Link Input (Inline Connector) */}
        {(quickLinkOpen || !remoteUrl) && (
          <div
            style={{
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-primary)',
              borderRadius: '6px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, marginLeft: '6px' }}>
              <Link2 size={12} color="var(--accent-primary)" />
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                GitHub Repository Link
              </span>
            </div>
            <input
              type="text"
              placeholder="https://github.com/username/repo.git"
              value={quickUrl}
              onChange={(e) => setQuickUrl(e.target.value)}
              style={{
                width: '100%',
                fontSize: '11px',
                padding: '4px 6px',
                backgroundColor: 'var(--bg-sidebar)',
                border: '1px solid var(--border-secondary)',
                borderRadius: '4px',
                color: 'var(--text-primary)',
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              <button
                onClick={handleQuickConnect}
                disabled={!quickUrl.trim()}
                style={{
                  flex: 1,
                  padding: '4px',
                  backgroundColor: 'var(--accent-primary)',
                  border: 'none',
                  borderRadius: '3px',
                  color: 'var(--on-accent, #ffffff)',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  opacity: !quickUrl.trim() ? 0.6 : 1,
                }}
              >
                {remoteUrl ? 'Update Remote' : 'Connect Workspace'}
              </button>
              <button
                onClick={handleQuickClone}
                disabled={!quickUrl.trim() || isCloning}
                style={{
                  flex: 1,
                  padding: '4px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: '3px',
                  color: 'var(--text-primary)',
                  fontSize: '10px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  opacity: !quickUrl.trim() ? 0.6 : 1,
                }}
              >
                {isCloning ? 'Cloning...' : 'Clone New Project'}
              </button>
              {remoteUrl && (
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  disabled={isDisconnecting}
                  style={{
                    width: '100%',
                    padding: '4px',
                    backgroundColor: 'rgba(248, 81, 73, 0.1)',
                    border: '1px solid rgba(248, 81, 73, 0.35)',
                    borderRadius: '3px',
                    color: 'var(--error)',
                    fontSize: '10px',
                    fontWeight: 600,
                    cursor: isDisconnecting ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                  }}
                >
                  <Unlink size={11} />
                  <span>{isDisconnecting ? 'Disconnecting...' : 'Disconnect Current Repo'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Remote Sync Action Bar (Push / Pull / Fetch) */}
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          <button
            onClick={() => pull()}
            disabled={isPulling || !remoteUrl}
            title={remoteUrl ? 'Pull latest commits from GitHub' : 'Connect a repository link first'}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              padding: '5px',
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '4px',
              color: behind > 0 ? 'var(--warning)' : 'var(--text-secondary)',
              fontSize: '11px',
              cursor: !remoteUrl ? 'not-allowed' : 'pointer',
              opacity: !remoteUrl ? 0.5 : 1,
              fontWeight: behind > 0 ? 600 : 400,
            }}
          >
            <DownloadCloud size={12} className={isPulling ? 'animate-bounce' : ''} />
            <span>Pull{behind > 0 ? ` (${behind})` : ''}</span>
          </button>

          <button
            onClick={() => push()}
            disabled={isPushing || !remoteUrl}
            title={remoteUrl ? 'Push committed changes to GitHub' : 'Connect a repository link first'}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              padding: '5px',
              backgroundColor: ahead > 0 && remoteUrl ? 'rgba(88, 166, 255, 0.15)' : 'var(--bg-main)',
              border: ahead > 0 && remoteUrl ? '1px solid var(--accent-primary)' : '1px solid var(--border-secondary)',
              borderRadius: '4px',
              color: ahead > 0 && remoteUrl ? 'var(--accent-primary)' : 'var(--text-secondary)',
              fontSize: '11px',
              cursor: !remoteUrl ? 'not-allowed' : 'pointer',
              opacity: !remoteUrl ? 0.5 : 1,
              fontWeight: ahead > 0 && remoteUrl ? 600 : 400,
            }}
          >
            <UploadCloud size={12} className={isPushing ? 'animate-bounce' : ''} />
            <span>Push{ahead > 0 ? ` (${ahead})` : ''}</span>
          </button>

          <button
            onClick={() => fetch()}
            disabled={!remoteUrl}
            title={remoteUrl ? 'Fetch references from all remotes' : 'Connect a repository link first'}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '5px 8px',
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '4px',
              color: 'var(--text-secondary)',
              fontSize: '11px',
              cursor: !remoteUrl ? 'not-allowed' : 'pointer',
              opacity: !remoteUrl ? 0.5 : 1,
            }}
          >
            <RefreshCw size={11} />
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. COMMIT BOX SECTION */}
      {/* ========================================================= */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.4px' }}>
            COMMIT SECTION
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
            {totalUncommitted} changed
          </span>
        </div>

        <textarea
          placeholder="Commit message (Ctrl+Enter to commit)"
          value={commitMessage}
          onChange={(e) => setCommitMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={3}
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-small)',
            padding: '8px',
            color: 'var(--text-primary)',
            resize: 'none',
            fontSize: '12px',
            fontFamily: 'inherit',
            outline: 'none',
            lineHeight: 1.4,
          }}
        />

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            icon={<Check size={13} />}
            onClick={() => commit()}
            disabled={!commitMessage.trim() || isLoading || isPushing || isPulling}
            style={{ flex: 1, fontSize: '11px', padding: '6px 10px' }}
          >
            Commit
          </Button>

          <Button
            variant="secondary"
            icon={<Send size={12} />}
            onClick={() => commitAndPush()}
            disabled={!commitMessage.trim() || isLoading || isPushing || isPulling}
            title="Commit & Push to GitHub in 1 click"
            style={{ fontSize: '11px', padding: '6px 10px' }}
          >
            Commit & Push
          </Button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 4. STAGED CHANGES SECTION */}
      {/* ========================================================= */}
      {staged.length > 0 && (
        <div style={{ borderBottom: '1px solid var(--border-secondary)' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 12px',
              backgroundColor: 'var(--bg-panel)',
              cursor: 'pointer',
            }}
            onClick={() => setStagedOpen(!stagedOpen)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              {stagedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                STAGED CHANGES
              </span>
              <span
                style={{
                  fontSize: '10px',
                  backgroundColor: 'rgba(88, 166, 255, 0.2)',
                  color: 'var(--accent-bright)',
                  borderRadius: '10px',
                  padding: '0 6px',
                  fontWeight: 700,
                }}
              >
                {staged.length}
              </span>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                unstageAll();
              }}
              title="Unstage all files"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '2px 4px',
                display: 'flex',
                alignItems: 'center',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
            >
              <Minus size={13} />
            </button>
          </div>

          {stagedOpen && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {staged.map((file) => (
                <FileRow
                  key={`staged-${file.path}`}
                  file={file}
                  isStaged={true}
                  onUnstage={() => unstageFiles([file.path])}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 5. WORKING CHANGES SECTION */}
      {/* ========================================================= */}
      <div style={{ borderBottom: '1px solid var(--border-secondary)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 12px',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            cursor: 'pointer',
          }}
          onClick={() => setChangesOpen(!changesOpen)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {changesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              CHANGES
            </span>
            <span
              style={{
                fontSize: '10px',
                backgroundColor: 'var(--bg-hover)',
                color: 'var(--text-secondary)',
                borderRadius: '10px',
                padding: '0 6px',
                fontWeight: 700,
              }}
            >
              {allWorkingChanges.length}
            </span>
          </div>

          {allWorkingChanges.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, marginLeft: '6px' }}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  discardFiles(allWorkingChanges.map((f) => f.path));
                }}
                title="Discard all changes"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
              >
                <RotateCcw size={12} />
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  stageAll();
                }}
                title="Stage all changes"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
              >
                <Plus size={13} />
              </button>
            </div>
          )}
        </div>

        {changesOpen && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {allWorkingChanges.length === 0 ? (
              <div style={{ padding: '8px 16px', fontSize: '11px', color: 'var(--text-muted)' }}>
                Working tree clean • No pending changes
              </div>
            ) : (
              allWorkingChanges.map((file) => (
                <FileRow
                  key={`unstaged-${file.path}`}
                  file={file}
                  isStaged={false}
                  onStage={() => stageFiles([file.path])}
                  onDiscard={() => discardFiles([file.path])}
                />
              ))
            )}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* 6. GITHUB REPOSITORY TOOLS & CLOUD LINKS */}
      {/* ========================================================= */}
      {remoteUrl && (
        <div style={{ borderBottom: '1px solid var(--border-secondary)' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 12px',
              backgroundColor: 'var(--bg-panel)',
              cursor: 'pointer',
            }}
            onClick={() => setGithubToolsOpen(!githubToolsOpen)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              {githubToolsOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <Github size={12} color="var(--accent-primary)" />
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                GITHUB REPOSITORY LINKS
              </span>
            </div>
          </div>

          {githubToolsOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', padding: '4px 8px', gap: '2px' }}>
              <div
                onClick={() => openRemotePage('')}
                style={cloudLinkStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <ExternalLink size={12} color="var(--accent-primary)" />
                <span>Open Repository on GitHub</span>
              </div>
              <div
                onClick={() => openRemotePage('pulls')}
                style={cloudLinkStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <GitPullRequest size={12} color="var(--success)" />
                <span>Pull Requests</span>
              </div>
              <div
                onClick={() => openRemotePage('actions')}
                style={cloudLinkStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <CircleDot size={12} color="var(--warning)" />
                <span>GitHub Actions (CI/CD)</span>
              </div>
              <div
                onClick={() => openRemotePage('releases')}
                style={cloudLinkStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <Tag size={12} color="var(--info)" />
                <span>Releases & Firmware Assets</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 7. COMMIT HISTORY LOG */}
      {/* ========================================================= */}
      <div style={{ marginTop: 'auto' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 12px',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            cursor: 'pointer',
            borderTop: '1px solid var(--border-secondary)',
          }}
          onClick={() => setHistoryOpen(!historyOpen)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {historyOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Clock size={12} color="var(--accent-primary)" />
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              RECENT COMMITS ({commits.length})
            </span>
          </div>
        </div>

        {historyOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '200px', overflowY: 'auto' }}>
            {commits.map((c) => (
              <div
                key={c.hash}
                style={{
                  padding: '6px 12px',
                  borderBottom: '1px solid var(--border-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                onClick={() => {
                  void writeClipboardText(c.hash).then((ok) =>
                    ok
                      ? notificationService.success(`Copied commit hash ${c.shortHash}`)
                      : notificationService.info(`${c.shortHash} · ${c.message}`)
                  );
                }}
                title={`${c.hash}\n${c.message}\n(Click to copy full commit hash)`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 500,
                      color: 'var(--text-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {c.message}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 600,
                        padding: '1px 5px',
                        borderRadius: '3px',
                        backgroundColor: c.isDelivered !== false ? 'color-mix(in srgb, var(--success) 15%, transparent)' : 'color-mix(in srgb, var(--warning) 15%, transparent)',
                        color: c.isDelivered !== false ? 'var(--success)' : 'var(--warning)',
                        whiteSpace: 'nowrap',
                      }}
                      title={c.isDelivered !== false ? 'Delivered to GitHub (origin)' : 'Pending Delivery (Local only)'}
                    >
                      {c.isDelivered !== false ? '✓ Delivered' : '⏳ Pending'}
                    </span>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        fontSize: '10px',
                        color: 'var(--accent-bright)',
                        backgroundColor: 'rgba(88, 166, 255, 0.1)',
                        padding: '1px 4px',
                        borderRadius: '3px',
                        flexShrink: 0,
                      }}
                    >
                      {c.shortHash}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', color: 'var(--text-muted)' }}>
                  <span>{c.author}</span>
                  <span>•</span>
                  <span>{c.relativeTime}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
};

const cloudLinkStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '5px 8px',
  borderRadius: '4px',
  fontSize: '11px',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  transition: 'background-color 150ms ease',
};

// Helper component for file list item
const FileRow: React.FC<{
  file: GitFileChange;
  isStaged: boolean;
  onStage?: () => void;
  onUnstage?: () => void;
  onDiscard?: () => void;
}> = ({ file, isStaged, onStage, onUnstage, onDiscard }) => {
  const [hovered, setHovered] = useState(false);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'M':
        return 'var(--warning)';
      case 'A':
      case 'U':
        return 'var(--success)';
      case 'D':
        return 'var(--error)';
      default:
        return 'var(--text-secondary)';
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '4px 12px',
        fontSize: '12px',
        cursor: 'pointer',
        backgroundColor: hovered ? 'var(--bg-hover)' : 'transparent',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', minWidth: 0, flex: 1 }}>
        <FileLanguageIcon fileName={file.name} size={14} />
        <span
          style={{
            fontWeight: 500,
            color: 'var(--text-primary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {file.name}
        </span>
        {file.directory && (
          <span
            style={{
              fontSize: '10px',
              color: 'var(--text-muted)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {file.directory}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, marginLeft: '6px' }}>
        {hovered ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
            {isStaged ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onUnstage?.();
                }}
                title="Unstage changes"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
              >
                <Minus size={12} />
              </button>
            ) : (
              <>
                {onDiscard && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDiscard();
                    }}
                    title="Discard changes"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                  >
                    <RotateCcw size={11} />
                  </button>
                )}
                {onStage && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onStage();
                    }}
                    title="Stage changes"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                  >
                    <Plus size={12} />
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: getStatusColor(file.status),
            }}
          >
            {file.status}
          </span>
        )}
      </div>
    </div>
  );
};
