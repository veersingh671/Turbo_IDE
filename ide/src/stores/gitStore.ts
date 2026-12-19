import { create } from 'zustand';
import { GitCommitInfo, GitFileChange } from '../types/git';
import { gitService } from '../services/gitService';
import { notificationService } from '../services/notificationService';

interface GitStore {
  isRepo: boolean;
  branch: string;
  remoteUrl: string | null;
  remoteName: string | null;
  ahead: number;
  behind: number;
  staged: GitFileChange[];
  unstaged: GitFileChange[];
  untracked: GitFileChange[];
  clean: boolean;
  commits: GitCommitInfo[];
  branches: string[];
  isLoading: boolean;
  isPushing: boolean;
  isPulling: boolean;
  isCloning: boolean;
  commitMessage: string;

  setCommitMessage: (msg: string) => void;
  refreshStatus: () => Promise<void>;
  loadCommits: () => Promise<void>;
  loadBranches: () => Promise<void>;
  stageFiles: (paths: string[]) => Promise<void>;
  stageAll: () => Promise<void>;
  unstageFiles: (paths: string[]) => Promise<void>;
  unstageAll: () => Promise<void>;
  discardFiles: (paths: string[]) => Promise<void>;
  commit: (customMessage?: string) => Promise<boolean>;
  commitAndPush: (customMessage?: string) => Promise<boolean>;
  push: () => Promise<boolean>;
  pull: () => Promise<boolean>;
  fetch: () => Promise<boolean>;
  cloneProject: (url: string, dest?: string) => Promise<boolean>;
  connectRemoteUrl: (url: string) => Promise<boolean>;
  disconnectRemoteUrl: () => Promise<boolean>;
  switchBranch: (branch: string, createNew?: boolean) => Promise<boolean>;
}

export const useGitStore = create<GitStore>((set, get) => ({
  isRepo: false,
  branch: 'main',
  remoteUrl: null,
  remoteName: null,
  ahead: 0,
  behind: 0,
  staged: [],
  unstaged: [],
  untracked: [],
  clean: true,
  commits: [],
  branches: ['main'],
  isLoading: false,
  isPushing: false,
  isPulling: false,
  isCloning: false,
  commitMessage: '',

  setCommitMessage: (commitMessage) => set({ commitMessage }),

  refreshStatus: async () => {
    set({ isLoading: true });
    try {
      const status = await gitService.getStatus();
      set({
        isRepo: status.isRepo,
        branch: status.branch || 'main',
        remoteUrl: status.remoteUrl,
        remoteName: status.remoteName,
        ahead: status.ahead,
        behind: status.behind,
        staged: status.staged,
        unstaged: status.unstaged,
        untracked: status.untracked,
        clean: status.clean,
      });
      // Also refresh branches and history in parallel
      get().loadCommits();
      get().loadBranches();
    } catch (err: any) {
      console.error('Failed to get git status:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  loadCommits: async () => {
    try {
      const rawCommits = await gitService.getLog(20);
      const ahead = get().ahead;
      const commits = rawCommits.map((c, index) => ({
        ...c,
        isDelivered: index >= ahead,
      }));
      set({ commits });
    } catch (err) {
      console.error('Failed to load commits:', err);
    }
  },

  loadBranches: async () => {
    try {
      const { current, branches } = await gitService.getBranches();
      set({ branch: current, branches });
    } catch (err) {
      console.error('Failed to load branches:', err);
    }
  },

  stageFiles: async (paths: string[]) => {
    const res = await gitService.stage(paths);
    if (res.success) {
      await get().refreshStatus();
    } else {
      notificationService.error(res.error || 'Failed to stage files');
    }
  },

  stageAll: async () => {
    const res = await gitService.stage([]);
    if (res.success) {
      notificationService.info('Staged all changes');
      await get().refreshStatus();
    } else {
      notificationService.error(res.error || 'Failed to stage all changes');
    }
  },

  unstageFiles: async (paths: string[]) => {
    const res = await gitService.unstage(paths);
    if (res.success) {
      await get().refreshStatus();
    } else {
      notificationService.error(res.error || 'Failed to unstage files');
    }
  },

  unstageAll: async () => {
    const res = await gitService.unstage([]);
    if (res.success) {
      notificationService.info('Unstaged all changes');
      await get().refreshStatus();
    } else {
      notificationService.error(res.error || 'Failed to unstage all changes');
    }
  },

  discardFiles: async (paths: string[]) => {
    const res = await gitService.discard(paths);
    if (res.success) {
      notificationService.info('Changes discarded');
      await get().refreshStatus();
    } else {
      notificationService.error(res.error || 'Failed to discard changes');
    }
  },

  commit: async (customMessage?: string) => {
    const msg = customMessage !== undefined ? customMessage : get().commitMessage;
    if (!msg || !msg.trim()) {
      notificationService.warning('Please enter a commit message');
      return false;
    }

    const { staged, unstaged, untracked } = get();
    const stageAll = staged.length === 0 && (unstaged.length > 0 || untracked.length > 0);

    const res = await gitService.commit(msg, stageAll);
    if (res.success) {
      notificationService.success(`Committed: "${msg.trim()}"`);
      set({ commitMessage: '' });
      await get().refreshStatus();
      return true;
    } else {
      notificationService.error(res.error || 'Commit failed');
      return false;
    }
  },

  commitAndPush: async (customMessage?: string) => {
    const success = await get().commit(customMessage);
    if (success) {
      return await get().push();
    }
    return false;
  },

  push: async () => {
    set({ isPushing: true });
    try {
      const res = await gitService.push(get().branch);
      if (res.success) {
        notificationService.success('Pushed successfully to remote GitHub origin!');
        await get().refreshStatus();
        return true;
      } else {
        notificationService.error(res.error || res.stderr || 'Push failed. Check remote credentials/permissions.');
        return false;
      }
    } finally {
      set({ isPushing: false });
    }
  },

  pull: async () => {
    set({ isPulling: true });
    try {
      const res = await gitService.pull(get().branch);
      if (res.success) {
        notificationService.success('Workspace updated from GitHub remote!');
        await get().refreshStatus();
        return true;
      } else {
        notificationService.error(res.error || res.stderr || 'Pull failed');
        return false;
      }
    } finally {
      set({ isPulling: false });
    }
  },

  fetch: async () => {
    const res = await gitService.fetch();
    if (res.success) {
      notificationService.info('Fetched latest references from GitHub');
      await get().refreshStatus();
      return true;
    } else {
      notificationService.error(res.error || 'Fetch failed');
      return false;
    }
  },

  cloneProject: async (url: string, dest?: string) => {
    if (!url || !url.trim()) {
      notificationService.warning('Please enter a valid GitHub repository URL');
      return false;
    }
    set({ isCloning: true });
    try {
      const res = await gitService.clone(url.trim(), dest);
      if (res.success) {
        notificationService.success(`Successfully cloned ${res.repoName || 'repository'}!`);
        await get().refreshStatus();
        return true;
      } else {
        notificationService.error(res.error || 'Clone operation failed');
        return false;
      }
    } finally {
      set({ isCloning: false });
    }
  },

  connectRemoteUrl: async (url: string) => {
    if (!url || !url.trim()) {
      notificationService.warning('Please enter a valid repository URL');
      return false;
    }
    const res = await gitService.connectRemote(url.trim());
    if (res.success) {
      notificationService.success(`Connected to remote: ${url.trim()}`);
      await get().refreshStatus();
      return true;
    } else {
      notificationService.error(res.error || 'Failed to connect repository link');
      return false;
    }
  },

  disconnectRemoteUrl: async () => {
    const res = await gitService.disconnectRemote();
    if (res.success) {
      set({ remoteUrl: null, remoteName: null, ahead: 0, behind: 0 });
      notificationService.info('Disconnected remote repository (origin). Local files and commit history preserved.');
      await get().refreshStatus();
      return true;
    } else {
      notificationService.error(res.error || 'Failed to disconnect remote repository');
      return false;
    }
  },

  switchBranch: async (branch: string, createNew?: boolean) => {
    const res = await gitService.checkoutBranch(branch, createNew);
    if (res.success) {
      notificationService.success(`Switched to branch "${branch}"`);
      await get().refreshStatus();
      return true;
    } else {
      notificationService.error(res.error || `Failed to switch to ${branch}`);
      return false;
    }
  },
}));
