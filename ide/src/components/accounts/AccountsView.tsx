import React, { useEffect, useMemo, useState } from 'react';
import { Github, LogIn, LogOut, RefreshCw, ExternalLink, Cloud, CheckCircle2, Copy, Smartphone, Download, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { notificationService } from '../../services/notificationService';
import { useAccountStore } from '../../stores/accountStore';
import { SidebarViewHeader } from '../common/SidebarViewHeader';

export const AccountsView: React.FC = () => {
  const {
    connected,
    ghInstalled,
    installingGh,
    account,
    loading,
    error,
    refresh,
    login: loginAccount,
    installCli: installGhCli,
    logout: logoutAccount,
  } = useAccountStore();
  const [syncing, setSyncing] = useState(false);
  const [loginProgress, setLoginProgress] = useState('');
  const [confirmInstallOpen, setConfirmInstallOpen] = useState(false);
  const { setSettingsModalOpen } = useAppStore();
  const settings = useSettingsStore();

  const deviceCode = useMemo(() => {
    const match = loginProgress.match(/(?:code[:\s]+)?([A-Z0-9]{4}-[A-Z0-9]{4})\b/i);
    return match ? match[1].toUpperCase() : null;
  }, [loginProgress]);

  const copyDeviceCode = async () => {
    if (!deviceCode) return;
    try {
      await navigator.clipboard.writeText(deviceCode);
      notificationService.success('GitHub device code copied');
    } catch (copyError) {
      notificationService.error(`Could not copy device code: ${copyError instanceof Error ? copyError.message : String(copyError)}`);
    }
  };

  useEffect(() => {
    refresh();
    const unsubLogin = window.ideBackend?.github?.onLoginProgress?.((text) => {
      setLoginProgress((previous) => `${previous}${text}`.slice(-1200));
    });
    const unsubInstall = window.ideBackend?.github?.onInstallProgress?.((text) => {
      setLoginProgress((previous) => `${previous}${text}`.slice(-1200));
    });
    return () => {
      unsubLogin?.();
      unsubInstall?.();
    };
  }, []);

  const performLogin = async () => {
    const result = await loginAccount();
    if (result?.needsGhInstall) {
      setConfirmInstallOpen(true);
      return;
    }
    if (result?.success) {
      notificationService.success('Signed in to GitHub');
      await refresh();
    } else {
      notificationService.error(result?.error || 'GitHub sign-in failed');
    }
  };

  const login = async () => {
    setLoginProgress('');
    if (ghInstalled === false) {
      setConfirmInstallOpen(true);
      return;
    }
    await performLogin();
  };

  const handleConfirmInstallGh = async () => {
    setConfirmInstallOpen(false);
    setLoginProgress('Preparing GitHub CLI (gh) installation...\n');
    const installRes = await installGhCli();
    if (!installRes?.success) {
      notificationService.error(installRes?.error || 'Failed to install GitHub CLI');
      return;
    }
    notificationService.success('GitHub CLI installed! Opening GitHub sign-in...');
    await performLogin();
  };

  const logout = async () => {
    const result = await logoutAccount();
    if (result?.success) {
      notificationService.info('Signed out of GitHub');
    } else {
      notificationService.error(result?.error || 'GitHub sign-out failed');
    }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const result = await window.ideBackend?.github?.syncSettings({
        theme: settings.theme,
        editorFontSize: settings.editorFontSize,
        lineNumbers: settings.lineNumbers,
        wordWrap: settings.wordWrap,
        minimap: settings.minimap,
        autoSave: settings.autoSave,
      });
      if (result?.success) {
        notificationService.success('Turbo IDE settings synced to your GitHub account');
      } else {
        notificationService.error(result?.error || 'Settings sync failed');
      }
    } catch (syncError) {
      notificationService.error(`Settings sync failed: ${syncError instanceof Error ? syncError.message : String(syncError)}`);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader
        title="ACCOUNTS"
        actions={
          <button
            type="button"
            className="sidebar-icon-action"
            title="Refresh account"
            onClick={() => refresh()}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        }
      />

      <div className="sidebar-panel-scroll" style={{ padding: '12px' }}>
        {error && (
          <div role="alert" style={{ marginBottom: '10px', color: 'var(--error)', fontSize: '11px', lineHeight: 1.4 }}>
            {error}
          </div>
        )}
        {connected && account ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {account.avatarUrl ? (
                <img src={account.avatarUrl} alt="" style={{ width: '44px', height: '44px', borderRadius: '50%' }} />
              ) : (
                <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'var(--bg-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Github size={22} />
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>{account.name || account.login}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <CheckCircle2 size={11} color="var(--success)" />
                  @{account.login}
                </div>
              </div>
            </div>

            {account.htmlUrl && (
              <button
                onClick={() => window.open(account.htmlUrl, '_blank')}
                style={{ height: '30px', border: '1px solid var(--border-primary)', borderRadius: '5px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'var(--bg-main)', fontSize: '11px' }}
              >
                <ExternalLink size={12} /> Open GitHub Profile
              </button>
            )}

            <button
              onClick={sync}
              disabled={syncing}
              style={{ height: '30px', borderRadius: '5px', background: 'var(--accent-primary)', color: 'var(--on-accent, #ffffff)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px' }}
            >
              <Cloud size={13} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing...' : 'Sync IDE Settings'}
            </button>

            <button
              onClick={() => setSettingsModalOpen(true)}
              style={{ height: '30px', border: '1px solid var(--border-primary)', borderRadius: '5px', color: 'var(--text-primary)', background: 'var(--bg-main)', fontSize: '11px' }}
            >
              Open Settings
            </button>

            <button
              onClick={logout}
              disabled={loading}
              style={{ height: '30px', border: 'none', color: 'var(--text-secondary)', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px' }}
            >
              <LogOut size={12} /> {loading ? 'Signing out...' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'var(--bg-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Github size={22} color="var(--text-secondary)" />
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600 }}>Sign in to GitHub</div>
            <div style={{ fontSize: '11px', lineHeight: 1.5, color: 'var(--text-muted)' }}>
              Sync settings and authenticate repository operations with your GitHub account.
            </div>
            {ghInstalled === false && !confirmInstallOpen && !installingGh && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid color-mix(in srgb, var(--warning) 40%, transparent)',
                  background: 'color-mix(in srgb, var(--warning) 10%, var(--bg-panel))',
                  color: 'var(--text-secondary)',
                  fontSize: '11px',
                  lineHeight: 1.45,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '7px',
                }}
              >
                <AlertTriangle size={14} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '1px' }} />
                <span>
                  GitHub CLI (<code>gh</code>) is not installed yet. Click <strong>Sign in with GitHub</strong> to install it with your confirmation.
                </span>
              </div>
            )}
            <button
              onClick={login}
              disabled={loading || installingGh}
              style={{
                height: '32px',
                borderRadius: '5px',
                background: 'var(--accent-primary)',
                color: 'var(--on-accent, #ffffff)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                fontSize: '12px',
                opacity: loading || installingGh ? 0.7 : 1,
                cursor: loading || installingGh ? 'wait' : 'pointer',
              }}
            >
              <LogIn size={13} />
              {installingGh
                ? 'Installing GitHub CLI...'
                : loading
                  ? 'Opening GitHub...'
                  : 'Sign in with GitHub'}
            </button>
            {confirmInstallOpen && (
              <div
                role="dialog"
                aria-label="Install GitHub CLI confirmation"
                style={{
                  padding: '11px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-focus)',
                  background: 'var(--bg-panel)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <Download size={14} style={{ color: 'var(--accent-bright)', flexShrink: 0 }} />
                  <span>Install GitHub CLI (gh)?</span>
                </div>
                <div style={{ fontSize: '11px', lineHeight: 1.45, color: 'var(--text-secondary)' }}>
                  GitHub login uses the official <code>gh</code> CLI, which was not detected on this system. Would you like Turbo IDE to install it now and continue signing in?
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => void handleConfirmInstallGh()}
                    disabled={installingGh}
                    style={{
                      flex: 1,
                      minWidth: '130px',
                      height: '29px',
                      borderRadius: '5px',
                      background: 'var(--accent-primary)',
                      color: 'var(--on-accent, #ffffff)',
                      fontSize: '11px',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                    }}
                  >
                    <Download size={12} />
                    Install &amp; Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmInstallOpen(false)}
                    disabled={installingGh}
                    style={{
                      height: '29px',
                      padding: '0 10px',
                      borderRadius: '5px',
                      border: '1px solid var(--border-primary)',
                      background: 'var(--bg-main)',
                      color: 'var(--text-secondary)',
                      fontSize: '11px',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {loginProgress && (
              <div
                style={{
                  maxHeight: '120px',
                  overflowY: 'auto',
                  padding: '8px',
                  borderRadius: '5px',
                  border: '1px solid var(--border-primary)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-secondary)',
                  fontFamily: 'var(--font-code)',
                  fontSize: '10px',
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                  userSelect: 'text',
                }}
              >
                {loginProgress}
              </div>
            )}
            {deviceCode && (
              <div
                style={{
                  padding: '12px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-focus)',
                  background: 'var(--bg-hover)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)', fontSize: '10px' }}>
                  <Smartphone size={12} />
                  ENTER THIS CODE ON GITHUB
                </div>
                <button
                  onClick={copyDeviceCode}
                  title="Copy GitHub device code"
                  style={{
                    letterSpacing: '3px',
                    fontFamily: 'var(--font-code)',
                    fontSize: '20px',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    background: 'var(--bg-main)',
                    border: '1px solid var(--border-primary)',
                    borderRadius: '5px',
                    padding: '8px 12px',
                    maxWidth: '100%',
                    wordBreak: 'break-all',
                  }}
                >
                  {deviceCode}
                </button>
                <button
                  onClick={() => window.open('https://github.com/login/device', '_blank')}
                  style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--accent-bright)', fontSize: '11px' }}
                >
                  <ExternalLink size={12} /> Open github.com/login/device
                </button>
                <button
                  onClick={copyDeviceCode}
                  style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)', fontSize: '10px' }}
                >
                  <Copy size={11} /> Copy code
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
