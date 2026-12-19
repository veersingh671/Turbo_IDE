import { create } from 'zustand';

export interface GitHubAccount {
  login: string;
  name?: string;
  avatarUrl?: string;
  htmlUrl?: string;
  publicRepos?: number;
  followers?: number;
}

interface AccountStore {
  connected: boolean;
  ghInstalled: boolean | null;
  ghPath: string | null;
  installingGh: boolean;
  account: GitHubAccount | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  login: () => Promise<{ success: boolean; needsGhInstall?: boolean; output?: string; error?: string } | undefined>;
  installCli: () => Promise<{ success: boolean; ghPath?: string; version?: string; error?: string } | undefined>;
  logout: () => Promise<{ success: boolean; output?: string; error?: string } | undefined>;
}

export const useAccountStore = create<AccountStore>((set) => ({
  connected: false,
  ghInstalled: null,
  ghPath: null,
  installingGh: false,
  account: null,
  loading: false,
  error: null,

  refresh: async () => {
    set({ loading: true, error: null });
    try {
      const result = await window.ideBackend?.github?.status();
      set({
        ghInstalled: typeof result?.ghInstalled === 'boolean' ? result.ghInstalled : null,
        ghPath: result?.ghPath || null,
        connected: Boolean(result?.connected),
        account: result?.account || null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      set({ error: message });
    } finally {
      set({ loading: false });
    }
  },

  login: async () => {
    set({ loading: true, error: null });
    try {
      const result = await window.ideBackend?.github?.login();
      if (result?.needsGhInstall) {
        set({ ghInstalled: false, connected: false, account: null });
        return result;
      }
      if (result?.success) {
        const status = await window.ideBackend?.github?.status();
        set({
          ghInstalled: typeof status?.ghInstalled === 'boolean' ? status.ghInstalled : true,
          ghPath: status?.ghPath || null,
          connected: Boolean(status?.connected),
          account: status?.account || null,
        });
      }
      if (!result?.success) set({ error: result?.error || 'GitHub sign-in failed' });
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      set({ error: message });
      return { success: false, error: message };
    } finally {
      set({ loading: false });
    }
  },

  installCli: async () => {
    set({ installingGh: true, error: null });
    try {
      const result = await window.ideBackend?.github?.installCli();
      if (result?.success) {
        set({
          ghInstalled: true,
          ghPath: result.ghPath || null,
          error: null,
        });
      } else {
        set({ error: result?.error || 'GitHub CLI installation failed' });
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      set({ error: message });
      return { success: false, error: message };
    } finally {
      set({ installingGh: false });
    }
  },

  logout: async () => {
    set({ loading: true, error: null });
    try {
      const result = await window.ideBackend?.github?.logout();
      if (result?.success) {
        set({ connected: false, account: null });
      } else {
        set({ error: result?.error || 'GitHub sign-out failed' });
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      set({ error: message });
      return { success: false, error: message };
    } finally {
      set({ loading: false });
    }
  },
}));
