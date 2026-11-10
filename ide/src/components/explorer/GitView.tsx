import React, { useState, useEffect } from 'react';
import {
  GitBranch,
  Check,
  RefreshCw,
  FileCode,
  Github,
  UploadCloud,
  DownloadCloud,
  Plus,
  Minus,
  RotateCcw,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  GitCommit,
  Clock,
  User,
  Link2,
  FolderGit2,
  Send,
} from 'lucide-react';
import { Button } from '../common/Button';
import { useGitStore } from '../../stores/gitStore';
import { useAppStore } from '../../stores/appStore';
import { notificationService } from '../../services/notificationService';
import { GitFileChange } from '../../types/git';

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
  } = useGitStore();

  const { setGitModalOpen } = useAppStore();

  const [historyOpen, setHistoryOpen] = useState(false);
  const [stagedOpen, setStagedOpen] = useState(true);
  const [changesOpen, setChangesOpen] = useState(true);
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
    const clean = remoteUrl.replace(/\.git$/i, '');
    const parts = clean.split('/');
    if (parts.length >= 2) {
      return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
    }
    return parts[parts.length - 1];
  };

  const openRemoteInBrowser = () => {
    if (remoteUrl) {
      const url = remoteUrl.replace(/\.git$/i, '');
      window.open(url, '_blank');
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
  const totalChanges = staged.length + allWorkingChanges.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      {/* 1. Header toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 12px 6px 12px',
          borderBottom: '1px solid var(--border-primary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <GitBranch size={16} color="var(--accent-primary)" />
          <span className="text-sidebar-heading" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.5px' }}>
            SOURCE CONTROL
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            onClick={() => refreshStatus()}
            title="Refresh Status"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '3px',
              display: 'flex',
              alignItems: 'center',
              borderRadius: '3px',
            }}
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={() => setGitModalOpen(true, 'clone')}
            title="Clone / Connect GitHub"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '3px',
              display: 'flex',
              alignItems: 'center',
              borderRadius: '3px',
            }}
          >
            <Github size={14} />
          </button>
        </div>
      </div>

      {/* 2. GitHub Remote Banner / Link Status */}
      <div
        style={{
          padding: '8px 12px',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        {remoteUrl ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div
              style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', overflow: 'hidden' }}
              onClick={openRemoteInBrowser}
              title={`Connected: ${remoteUrl}`}
            >
              <Github size={13} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {getRepoDisplayName()}
              </span>
              <ExternalLink size={10} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            </div>

            <button
              onClick={() => setGitModalOpen(true, 'connect')}
              title="Change repository link"
              style={{
                background: 'none',
                border: 'none',
                fontSize: '10px',
                color: 'var(--accent-primary)',
                cursor: 'pointer',
                padding: '2px 4px',
              }}
            >
              Change
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'rgba(234, 179, 8, 0.08)',
              padding: '6px 8px',
              borderRadius: '4px',
              border: '1px solid rgba(234, 179, 8, 0.2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Link2 size={12} color="#EAB308" />
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>No GitHub remote</span>
            </div>
            <button
              onClick={() => setGitModalOpen(true, 'connect')}
              style={{
                background: 'var(--accent-primary)',
                border: 'none',
                color: '#ffffff',
                borderRadius: '3px',
                padding: '2px 6px',
                fontSize: '10px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Connect
            </button>
          </div>
        )}

        {/* Branch & Sync Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' }}>
          {/* Branch Picker */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setBranchDropdownOpen(!branchDropdownOpen)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: 'var(--bg-main)',
                border: '1px solid var(--border-secondary)',
                borderRadius: '4px',
                padding: '3px 7px',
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
                  width: '200px',
                  backgroundColor: 'var(--bg-sidebar)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 'var(--radius-small)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                  zIndex: 100,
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
                      padding: '4px 6px',
                      fontSize: '11px',
                      borderRadius: '3px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: b === branch ? 'var(--bg-active)' : 'transparent',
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
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <input
                        type="text"
                        placeholder="New branch name"
                        value={newBranchInput}
                        onChange={(e) => setNewBranchInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleCreateBranch()}
                        style={{
                          flex: 1,
                          fontSize: '10px',
                          padding: '2px 4px',
                          backgroundColor: 'var(--bg-main)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: '2px',
                          color: '#fff',
                        }}
                        autoFocus
                      />
                      <button
                        onClick={handleCreateBranch}
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          border: 'none',
                          color: '#fff',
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
                        fontSize: '10px',
                        color: 'var(--accent-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Plus size={10} />
                      <span>Create new branch...</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sync Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              onClick={() => pull()}
              disabled={isPulling}
              title={`Pull from remote ${behind > 0 ? `(${behind} behind)` : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                padding: '3px 6px',
                backgroundColor: 'var(--bg-main)',
                border: '1px solid var(--border-secondary)',
                borderRadius: '3px',
                color: behind > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)',
                fontSize: '10px',
                cursor: 'pointer',
              }}
            >
              <DownloadCloud size={11} className={isPulling ? 'animate-bounce' : ''} />
              <span>Pull{behind > 0 ? ` ${behind}` : ''}</span>
            </button>

            <button
              onClick={() => push()}
              disabled={isPushing}
              title={`Push to remote ${ahead > 0 ? `(${ahead} ahead)` : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                padding: '3px 6px',
                backgroundColor: ahead > 0 ? 'rgba(88, 166, 255, 0.15)' : 'var(--bg-main)',
                border: ahead > 0 ? '1px solid var(--accent-primary)' : '1px solid var(--border-secondary)',
                borderRadius: '3px',
                color: ahead > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)',
                fontSize: '10px',
                cursor: 'pointer',
                fontWeight: ahead > 0 ? 600 : 400,
              }}
            >
              <UploadCloud size={11} className={isPushing ? 'animate-bounce' : ''} />
              <span>Push{ahead > 0 ? ` ↑${ahead}` : ''}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Commit Input Box Section */}
      <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
          }}
        />

        <div style={{ display: 'flex', gap: '6px' }}>
          <Button
            variant="primary"
            icon={<Check size={13} />}
            onClick={() => commit()}
            disabled={!commitMessage.trim()}
            style={{ flex: 1, fontSize: '11px', padding: '6px 10px' }}
          >
            Commit
          </Button>

          <Button
            variant="secondary"
            icon={<Send size={12} />}
            onClick={() => commitAndPush()}
            disabled={!commitMessage.trim()}
            title="Commit & Push to GitHub in one click"
            style={{ fontSize: '11px', padding: '6px 10px' }}
          >
            Commit & Push
          </Button>
        </div>
      </div>

      {/* 4. Staged Changes Section */}
      {staged.length > 0 && (
        <div style={{ marginBottom: '6px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 12px',
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              cursor: 'pointer',
            }}
            onClick={() => setStagedOpen(!stagedOpen)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              {stagedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                STAGED CHANGES
              </span>
              <span
                style={{
                  fontSize: '10px',
                  backgroundColor: 'rgba(88, 166, 255, 0.2)',
                  color: 'var(--accent-primary)',
                  borderRadius: '10px',
                  padding: '0 6px',
                  fontWeight: 600,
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
              title="Unstage All Changes"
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

      {/* 5. Working Changes Section */}
      <div style={{ marginBottom: '6px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 12px',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            cursor: 'pointer',
          }}
          onClick={() => setChangesOpen(!changesOpen)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {changesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              CHANGES
            </span>
            <span
              style={{
                fontSize: '10px',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                color: 'var(--text-secondary)',
                borderRadius: '10px',
                padding: '0 6px',
                fontWeight: 600,
              }}
            >
              {allWorkingChanges.length}
            </span>
          </div>

          {allWorkingChanges.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  discardFiles(allWorkingChanges.map((f) => f.path));
                }}
                title="Discard All Changes"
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
                title="Stage All Changes"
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
                No uncommitted changes in workspace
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

      {/* 6. Commit History Section (Collapsible) */}
      <div style={{ borderTop: '1px solid var(--border-secondary)', marginTop: 'auto' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 12px',
            cursor: 'pointer',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
          }}
          onClick={() => setHistoryOpen(!historyOpen)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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
                  notificationService.info(`Commit: ${c.shortHash} - ${c.message}`);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
                  <span
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '10px',
                      color: 'var(--accent-primary)',
                      backgroundColor: 'rgba(88, 166, 255, 0.1)',
                      padding: '1px 4px',
                      borderRadius: '3px',
                      flexShrink: 0,
                    }}
                  >
                    {c.shortHash}
                  </span>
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
  );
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
        return '#E2C08D'; // Yellow/Orange
      case 'A':
      case 'U':
        return '#73C991'; // Green
      case 'D':
        return '#F14C4C'; // Red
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
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
        <FileCode size={13} color="#569CD6" style={{ flexShrink: 0 }} />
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

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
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
