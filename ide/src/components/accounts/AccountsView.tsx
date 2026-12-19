import React, { useEffect, useMemo, useState } from 'react';
import { Github, LogIn, LogOut, RefreshCw, ExternalLink, Cloud, CheckCircle2, Copy, Smartphone } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { notificationService } from '../../services/notificationService';
import { useAccountStore } from '../../stores/accountStore';
import { SidebarViewHeader } from '../common/SidebarViewHeader';

export const AccountsView: React.FC = () => {
  const { connected, account, loading, error, refresh, login: loginAccount, logout: logoutAccount } = useAccountStore();
  const [syncing, setSyncing] = useState(false);
  const [loginProgress, setLoginProgress] = useState('');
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
    const unsubscribe = window.ideBackend?.github?.onLoginProgress?.((text) => {
      setLoginProgress((previous) => `${previous}${text}`.slice(-1200));
    });
    return unsubscribe;
  }, []);

  const login = async () => {
    setLoginProgress('');
    const result = await loginAccount();
    if (result?.success) {
      notificationService.success('Signed in to GitHub');
      await refresh();
    } else {
      notificationService.error(result?.error || 'GitHub sign-in failed');
    }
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
              style={{ height: '30px', borderRadius: '5px', background: 'var(--accent-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px' }}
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
            <button
              onClick={login}
              disabled={loading}
              style={{ height: '32px', borderRadius: '5px', background: 'var(--accent-primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px', fontSize: '12px' }}
            >
              <LogIn size={13} />
              {loading ? 'Opening GitHub...' : 'Sign in with GitHub'}
            </button>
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
                  style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--accent-primary)', fontSize: '11px' }}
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
