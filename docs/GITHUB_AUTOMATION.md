# GitHub Automation & Integration System

This document outlines the complete **GitHub Automation System** integrated into the IOT_BOX Embedded IDE and standalone tooling.

---

## 1. Overview & Capabilities

The system allows you to effortlessly connect any new or existing embedded project to GitHub using just a repository link. It includes a VS Code–grade Source Control & Commit panel, native Electron Git engine, and automated PowerShell/Batch CLI scripts.

### Key Highlights:
- **Automatic GitHub Link Connection:** Paste any repository URL (HTTPS or SSH) to immediately link the workspace, configure the `origin` remote, set up `main` branch, and sync.
- **1-Click Clone & Setup for New Projects:** Paste a GitHub link to clone a repository, initialize PlatformIO/firmware settings, and open directly in the IDE workbench.
- **Full Source Control & Commit Section:**
  - **Staged Changes** with single-click staging (`+`) and unstaging (`-`).
  - **Working Changes** (Modified, Added, Deleted, Untracked) with Discard (`↺`) and Stage All.
  - **Commit Box** with multi-line message support and `Ctrl+Enter` shortcut.
  - **Commit & Push Button** for single-click local commit and remote synchronization.
  - **Commit History Log** with short SHA badges, author tags, and relative timestamps.
  - **Branch Switcher & Creator** with drop-down selector and real-time ahead/behind push-pull indicators (`↑ 2 ↓ 0`).
- **Real-Time IDE Status Indicators:**
  - **Activity Bar:** Live badge showing the count of modified and uncommitted files.
  - **Status Bar:** Dynamic branch name pill with ahead/behind sync indicators.
  - **Title Bar:** Dedicated `Git` menu with all core actions and browser launch shortcuts.

---

## 2. Using the GitHub Automation in the Custom IDE

### A. Connecting Current Project to a GitHub Link
1. Open the IDE (`.\ide.cmd` or `.\ide.ps1`).
2. Navigate to the **Source Control** view in the Activity Bar (`Ctrl+Shift+G`), or click **Git -> Connect to GitHub Link...** in the top menu bar.
3. Paste your GitHub repository link:
   ```
   https://github.com/your-username/your-repository.git
   ```
4. (Optional) Check **"Automatically commit and push existing files to GitHub on connect"**.
5. Click **Connect to GitHub**. The IDE initializes Git if needed, sets remote `origin`, and activates live tracking.

### B. Cloning a New Project from GitHub
1. In the top TitleBar, select **Git -> Clone Repository from GitHub...** (or press `Ctrl+Shift+P` and choose `Git: Clone Repository from GitHub...`).
2. Enter the repository link.
3. (Optional) Specify a custom folder name or target directory.
4. Click **Clone & Open Project**. The repository is cloned, loaded into the workspace, and connected.

### C. Staging, Committing, and Pushing
1. The **CHANGES** list displays all modified, added, and untracked files with status tags (`M`, `A`, `D`, `U`).
2. Click `+` on any file to **Stage** it, or click the header `+` to **Stage All**.
3. Type your commit message in the textarea.
4. Choose:
   - **Commit:** Commits staged files locally.
   - **Commit & Push:** Commits and automatically pushes directly to GitHub in a single action!
5. Use the **Push `↑`** or **Pull `↓`** buttons anytime to sync with your remote branch.

---

## 3. Standalone CLI Automation Scripts

For automated workflows, CI/CD, or terminal development, the workspace includes dedicated automation scripts:

- [`git-automation.cmd`](file:///C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE/git-automation.cmd): Double-clickable Windows command wrapper.
- [`git-automation.ps1`](file:///C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE/git-automation.ps1): Full-featured PowerShell automation engine.

### Interactive Control Center:
Run without arguments to launch the visual dashboard:
```powershell
.\git-automation.cmd
# or
.\git-automation.ps1
```

```text
=========================================================
  GITHUB AUTOMATION CONTROL CENTER
=========================================================
Remote URL : https://github.com/veersingh671/IOT_BOX.git
Branch     : main  |  Uncommitted: 0  |  Ahead: 0 ^  Behind: 0 v
=========================================================
[1] Connect Current Project to GitHub Link
[2] Clone New GitHub Project by Link
[3] Auto-Commit & Push All Changes to GitHub
[4] Pull & Sync Latest Remote Changes
[5] View Detailed Status & Modified Files
[6] Open Repository on GitHub in Browser
[7] Launch Custom Embedded IDE Workbench
[0] Exit
=========================================================
```

### CLI Command Flags:
- **Connect link:**
  ```powershell
  .\git-automation.ps1 -Connect "https://github.com/veersingh671/IOT_BOX.git"
  ```
- **Clone new project:**
  ```powershell
  .\git-automation.ps1 -Clone "https://github.com/owner/new-repo.git" -Destination "..\new-repo"
  ```
- **1-Click Auto Stage, Commit, and Push:**
  ```powershell
  .\git-automation.ps1 -CommitPush "Updated sensor algorithms and telemetry"
  ```
- **Sync with remote:**
  ```powershell
  .\git-automation.ps1 -Sync
  ```
- **Status overview:**
  ```powershell
  .\git-automation.ps1 -Status
  ```

---

## 4. Architecture & IPC Flow

```mermaid
flowchart TD
    UserUI["User Interaction (Git View / Modal / TitleBar)"]
    Zustand["Zustand Git Store (useGitStore)"]
    Service["Git Service (gitService.ts)"]
    IPCBridge["Electron Preload IPC Bridge (ideBackend.git)"]
    NativeEngine["Electron Main Git Engine (main.cjs child_process)"]
    GitHubCloud["GitHub Cloud Remote Repository"]
    LocalGit["Local Git Repository & File System"]

    UserUI --> Zustand
    Zustand --> Service
    Service --> IPCBridge
    IPCBridge --> NativeEngine
    NativeEngine --> LocalGit
    NativeEngine --> GitHubCloud
```

### Electron Backend Handlers (`main.cjs`):
- `git:status`: Parses porcelain status, branch tracking, and remote origin.
- `git:stage` & `git:unstage`: Granular file and bulk index staging.
- `git:discard`: Safely checks out modified files and removes untracked working files.
- `git:commit`: Executes git commits with shell escaping.
- `git:push` & `git:pull`: Upstream-aware branch synchronization.
- `git:clone`: Clones target repos and updates active workspace pointer.
- `git:connectRemote`: Initializes repository if needed, sets `origin`, and configures `main`.
- `git:log`: Retrieves formatted commit logs with short hashes and relative times.
- `git:branches` & `git:checkoutBranch`: Local and remote branch management.
