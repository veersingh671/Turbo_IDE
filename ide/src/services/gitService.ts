import { GitCommitInfo, GitFileChange, GitOperationResult, GitStatusSummary } from '../types/git';
import './platformioService'; // Ensures Window.ideBackend types are loaded

// Fallback state for browser / development mode
let browserRepoState: GitStatusSummary = {
  isRepo: true,
  branch: 'main',
  remoteUrl: 'https://github.com/veersingh671/IOT_BOX.git',
  remoteName: 'origin',
  ahead: 0,
  behind: 0,
  staged: [],
  unstaged: [
    { path: 'src/main.cpp', name: 'main.cpp', directory: 'src', status: 'M', staged: false },
    { path: 'platformio.ini', name: 'platformio.ini', directory: '', status: 'M', staged: false },
  ],
  untracked: [
    { path: 'docs/api_reference.md', name: 'api_reference.md', directory: 'docs', status: 'U', staged: false },
  ],
  clean: false,
};

let browserCommits: GitCommitInfo[] = [
  {
    hash: '2471d8b53853cb3309e6826cf54fea148793c87d',
    shortHash: '2471d8b',
    author: 'veersingh671',
    date: '2026-11-10',
    relativeTime: '19 hours ago',
    message: 'feat(ide): implement custom embedded IDE workbench with React, Monaco and Electron',
  },
  {
    hash: '311363877f901d7b60861badac9173aef60f8f73',
    shortHash: '3113638',
    author: 'veersingh671',
    date: '2026-11-09',
    relativeTime: '1 day ago',
    message: 'makkinng owm ide for the advanced structure',
  },
  {
    hash: '1116a255d002e51c93b78f6496eadf51dfa61b7f',
    shortHash: '1116a25',
    author: 'veersingh671',
    date: '2026-11-05',
    relativeTime: '5 days ago',
    message: 'Make dynamic island notch transparent with frosted glass reflection and opacity presets',
  },
];

let browserBranches = ['main', 'develop', 'feature/git-automation'];

export const gitService = {
  async getStatus(): Promise<GitStatusSummary> {
    if (window.ideBackend?.git?.getStatus) {
      try {
        return await window.ideBackend.git.getStatus();
      } catch (err: any) {
        console.warn('Native git status error, falling back:', err);
      }
    }
    return { ...browserRepoState };
  },

  async stage(paths: string[]): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.stage) {
      return await window.ideBackend.git.stage(paths);
    }
    // Browser mock update
    if (paths.length === 0 || paths.includes('.') || paths.includes('*')) {
      browserRepoState.staged = [
        ...browserRepoState.staged,
        ...browserRepoState.unstaged.map((f) => ({ ...f, staged: true })),
        ...browserRepoState.untracked.map((f) => ({ ...f, status: 'A' as const, staged: true })),
      ];
      browserRepoState.unstaged = [];
      browserRepoState.untracked = [];
    } else {
      const movedUnstaged = browserRepoState.unstaged.filter((f) => paths.includes(f.path));
      const movedUntracked = browserRepoState.untracked.filter((f) => paths.includes(f.path));
      browserRepoState.unstaged = browserRepoState.unstaged.filter((f) => !paths.includes(f.path));
      browserRepoState.untracked = browserRepoState.untracked.filter((f) => !paths.includes(f.path));
      browserRepoState.staged.push(
        ...movedUnstaged.map((f) => ({ ...f, staged: true })),
        ...movedUntracked.map((f) => ({ ...f, status: 'A' as const, staged: true }))
      );
    }
    browserRepoState.clean =
      browserRepoState.staged.length === 0 &&
      browserRepoState.unstaged.length === 0 &&
      browserRepoState.untracked.length === 0;
    return { success: true };
  },

  async unstage(paths: string[]): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.unstage) {
      return await window.ideBackend.git.unstage(paths);
    }
    if (paths.length === 0 || paths.includes('.') || paths.includes('*')) {
      browserRepoState.unstaged = [
        ...browserRepoState.unstaged,
        ...browserRepoState.staged.map((f) => ({ ...f, staged: false })),
      ];
      browserRepoState.staged = [];
    } else {
      const toUnstage = browserRepoState.staged.filter((f) => paths.includes(f.path));
      browserRepoState.staged = browserRepoState.staged.filter((f) => !paths.includes(f.path));
      browserRepoState.unstaged.push(...toUnstage.map((f) => ({ ...f, staged: false })));
    }
    return { success: true };
  },

  async discard(paths: string[]): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.discard) {
      return await window.ideBackend.git.discard(paths);
    }
    browserRepoState.unstaged = browserRepoState.unstaged.filter((f) => !paths.includes(f.path));
    browserRepoState.untracked = browserRepoState.untracked.filter((f) => !paths.includes(f.path));
    browserRepoState.clean =
      browserRepoState.staged.length === 0 &&
      browserRepoState.unstaged.length === 0 &&
      browserRepoState.untracked.length === 0;
    return { success: true };
  },

  async commit(message: string, stageAll?: boolean): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.commit) {
      return await window.ideBackend.git.commit(message, stageAll);
    }

    if (stageAll) {
      await this.stage([]);
    }

    const filesToCommit = [...browserRepoState.staged];
    if (filesToCommit.length === 0 && browserRepoState.unstaged.length > 0) {
      // Auto-stage all if committing with empty staged
      await this.stage([]);
    }

    const shortHash = Math.random().toString(16).substring(2, 9);
    const newCommit: GitCommitInfo = {
      hash: shortHash + '89438df37498329482390840',
      shortHash,
      author: 'Current User',
      date: new Date().toISOString().split('T')[0],
      relativeTime: 'Just now',
      message: message.trim(),
    };

    browserCommits = [newCommit, ...browserCommits];
    browserRepoState.staged = [];
    browserRepoState.ahead += 1;
    browserRepoState.clean =
      browserRepoState.unstaged.length === 0 && browserRepoState.untracked.length === 0;

    return { success: true, message: `Committed: ${shortHash}` };
  },

  async push(branch?: string): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.push) {
      return await window.ideBackend.git.push(branch);
    }
    browserRepoState.ahead = 0;
    return { success: true, message: 'Successfully pushed all commits to remote origin.' };
  },

  async pull(branch?: string): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.pull) {
      return await window.ideBackend.git.pull(branch);
    }
    browserRepoState.behind = 0;
    return { success: true, message: 'Successfully pulled and updated local workspace.' };
  },

  async fetch(): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.fetch) {
      return await window.ideBackend.git.fetch();
    }
    return { success: true, message: 'Fetched latest references from remote.' };
  },

  async clone(
    url: string,
    destinationPath?: string
  ): Promise<GitOperationResult & { targetDir?: string; repoName?: string }> {
    if (window.ideBackend?.git?.clone) {
      return await window.ideBackend.git.clone(url, destinationPath);
    }

    const parts = url.split('/');
    const repoName = (parts[parts.length - 1] || 'new-project').replace(/\.git$/i, '');
    browserRepoState.remoteUrl = url;
    browserRepoState.staged = [];
    browserRepoState.unstaged = [];
    browserRepoState.untracked = [];
    browserRepoState.clean = true;
    browserRepoState.ahead = 0;
    browserRepoState.behind = 0;

    return { success: true, repoName, targetDir: destinationPath || `C:/Projects/${repoName}` };
  },

  async connectRemote(remoteUrl: string): Promise<GitOperationResult & { remoteUrl?: string }> {
    if (window.ideBackend?.git?.connectRemote) {
      return await window.ideBackend.git.connectRemote(remoteUrl);
    }
    browserRepoState.remoteUrl = remoteUrl.trim();
    browserRepoState.remoteName = 'origin';
    browserRepoState.isRepo = true;
    return { success: true, remoteUrl: remoteUrl.trim() };
  },

  async getLog(limit = 20): Promise<GitCommitInfo[]> {
    if (window.ideBackend?.git?.getLog) {
      return await window.ideBackend.git.getLog(limit);
    }
    return browserCommits.slice(0, limit);
  },

  async getBranches(): Promise<{ current: string; branches: string[] }> {
    if (window.ideBackend?.git?.getBranches) {
      return await window.ideBackend.git.getBranches();
    }
    return { current: browserRepoState.branch, branches: browserBranches };
  },

  async checkoutBranch(branch: string, createNew?: boolean): Promise<GitOperationResult> {
    if (window.ideBackend?.git?.checkoutBranch) {
      return await window.ideBackend.git.checkoutBranch(branch, createNew);
    }
    if (createNew && !browserBranches.includes(branch)) {
      browserBranches.push(branch);
    }
    browserRepoState.branch = branch;
    return { success: true, message: `Switched to branch ${branch}` };
  },
};
