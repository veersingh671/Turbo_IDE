export type GitFileStatusType = 'M' | 'A' | 'D' | 'U' | 'R' | 'C' | '?' | '!';

export interface GitFileChange {
  path: string;
  name: string;
  directory: string;
  status: GitFileStatusType;
  staged: boolean;
}

export interface GitCommitInfo {
  hash: string;
  shortHash: string;
  author: string;
  email?: string;
  date: string;
  relativeTime: string;
  message: string;
  isDelivered?: boolean;
}

export interface GitStatusSummary {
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
}

export interface GitOperationResult {
  success: boolean;
  message?: string;
  error?: string;
  output?: string;
  stderr?: string;
  stdout?: string;
}

export interface IDEBackendGit {
  getStatus: () => Promise<GitStatusSummary>;
  stage: (paths: string[]) => Promise<GitOperationResult>;
  unstage: (paths: string[]) => Promise<GitOperationResult>;
  discard: (paths: string[]) => Promise<GitOperationResult>;
  commit: (message: string, stageAll?: boolean) => Promise<GitOperationResult>;
  push: (branch?: string) => Promise<GitOperationResult>;
  pull: (branch?: string) => Promise<GitOperationResult>;
  fetch: () => Promise<GitOperationResult>;
  clone: (url: string, destinationPath?: string) => Promise<GitOperationResult & { targetDir?: string; repoName?: string }>;
  connectRemote: (remoteUrl: string) => Promise<GitOperationResult & { remoteUrl?: string }>;
  disconnectRemote: () => Promise<GitOperationResult & { disconnected?: boolean; previousRemoteUrl?: string }>;
  getLog: (limit?: number) => Promise<GitCommitInfo[]>;
  getBranches: () => Promise<{ current: string; branches: string[] }>;
  checkoutBranch: (branch: string, createNew?: boolean) => Promise<GitOperationResult>;
}
