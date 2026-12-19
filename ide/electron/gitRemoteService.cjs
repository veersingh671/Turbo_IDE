class GitRemoteService {
  static async getPrimaryRemote(runGitFn) {
    const originRes = await runGitFn(['remote', 'get-url', 'origin']);
    if (originRes?.success && originRes.stdout) {
      return { remoteName: 'origin', remoteUrl: originRes.stdout.trim() };
    }

    const listRes = await runGitFn(['remote']);
    if (listRes?.success && listRes.stdout) {
      const firstRemote = listRes.stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(Boolean);
      if (firstRemote) {
        const urlRes = await runGitFn(['remote', 'get-url', firstRemote]);
        if (urlRes?.success && urlRes.stdout) {
          return { remoteName: firstRemote, remoteUrl: urlRes.stdout.trim() };
        }
      }
    }

    return { remoteName: null, remoteUrl: null };
  }

  static async connectRemote(runGitFn, remoteUrl) {
    const cleanUrl = String(remoteUrl || '').trim();
    if (!cleanUrl) {
      return { success: false, error: 'Repository link is required' };
    }

    const repoCheck = await runGitFn(['rev-parse', '--is-inside-work-tree']);
    if (!repoCheck?.success || repoCheck.stdout !== 'true') {
      const initRes = await runGitFn(['init']);
      if (!initRes?.success) return initRes;
    }

    const checkRemote = await runGitFn(['remote', 'get-url', 'origin']);
    if (checkRemote?.success) {
      const setRes = await runGitFn(['remote', 'set-url', 'origin', cleanUrl]);
      if (!setRes?.success) return setRes;
    } else {
      const addRes = await runGitFn(['remote', 'add', 'origin', cleanUrl]);
      if (!addRes?.success) return addRes;
    }

    await runGitFn(['branch', '-M', 'main']);
    return { success: true, remoteUrl: cleanUrl };
  }

  static async disconnectRemote(runGitFn) {
    const repoCheck = await runGitFn(['rev-parse', '--is-inside-work-tree']);
    if (!repoCheck?.success || repoCheck.stdout !== 'true') {
      return {
        success: true,
        disconnected: true,
        removedRemotes: [],
        message: 'No active git repository in workspace.',
      };
    }

    const primary = await this.getPrimaryRemote(runGitFn);
    const listRes = await runGitFn(['remote']);
    const remotes = listRes?.success && listRes.stdout
      ? listRes.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      : primary.remoteName
        ? [primary.remoteName]
        : [];

    if (remotes.length === 0) {
      await runGitFn(['branch', '--unset-upstream']);
      return {
        success: true,
        disconnected: true,
        removedRemotes: [],
        message: 'No remote repository connected.',
      };
    }

    const removedRemotes = [];
    for (const remoteName of remotes) {
      const remRes = await runGitFn(['remote', 'remove', remoteName]);
      if (!remRes?.success) {
        return {
          success: false,
          error: remRes?.stderr || remRes?.error || `Failed to remove remote "${remoteName}"`,
        };
      }
      removedRemotes.push(remoteName);
    }

    // Best-effort clear any leftover upstream tracking metadata
    await runGitFn(['branch', '--unset-upstream']);

    const remaining = await this.getPrimaryRemote(runGitFn);
    if (remaining.remoteUrl) {
      return {
        success: false,
        error: `Remote "${remaining.remoteName || 'origin'}" could not be disconnected.`,
      };
    }

    return {
      success: true,
      disconnected: true,
      removedRemotes,
      previousRemoteUrl: primary.remoteUrl || undefined,
    };
  }
}

module.exports = GitRemoteService;
