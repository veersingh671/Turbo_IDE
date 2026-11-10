<#
.SYNOPSIS
    Automated Git & GitHub Integration System for Embedded Projects

.DESCRIPTION
    Automates GitHub repository connection, cloning, staging, committing,
    and pushing with a single link or 1-click command.

.PARAMETER Connect
    GitHub repository URL to connect the current workspace to (e.g. https://github.com/user/repo.git)

.PARAMETER Clone
    GitHub repository URL to clone a new project from.

.PARAMETER Destination
    Target folder path for cloning.

.PARAMETER CommitPush
    Commit message to automatically stage all changes, commit, and push to GitHub.

.PARAMETER Sync
    Fetch and pull latest changes from the remote GitHub repository.

.PARAMETER Status
    Display repository link, branch, ahead/behind counters, and changed files.
#>

[CmdletBinding()]
param(
    [string]$Connect,
    [string]$Clone,
    [string]$Destination,
    [string]$CommitPush,
    [switch]$Sync,
    [switch]$Status,
    [switch]$Interactive
)

function Write-Header {
    param([string]$Title)
    Write-Host ""
    Write-Host "=========================================================" -ForegroundColor Cyan
    Write-Host "  $Title" -ForegroundColor Yellow
    Write-Host "=========================================================" -ForegroundColor Cyan
}

function Test-GitInstalled {
    try {
        $null = git --version
        return $true
    } catch {
        Write-Host "[ERROR] Git is not installed or not in system PATH." -ForegroundColor Red
        Write-Host "Please install Git from https://git-scm.com/downloads" -ForegroundColor Yellow
        return $false
    }
}

function Get-RepoInfo {
    $info = @{
        IsRepo = $false
        RemoteUrl = $null
        Branch = "main"
        Ahead = 0
        Behind = 0
        ChangedCount = 0
    }

    if (-not (Test-Path ".git")) {
        return $info
    }

    $info.IsRepo = $true

    # Remote URL
    try {
        $remote = git remote get-url origin 2>$null
        if ($remote) { $info.RemoteUrl = $remote.Trim() }
    } catch {}

    # Branch and ahead/behind
    try {
        $branchInfo = git status --porcelain=v1 -b 2>$null
        if ($branchInfo) {
            $lines = $branchInfo -split "`n"
            if ($lines.Count -gt 0 -and $lines[0].StartsWith("## ")) {
                $bLine = $lines[0].Substring(3).Trim()
                $info.Branch = ($bLine -split "\.\.\.")[0].Trim()
                if ($bLine -match "ahead (\d+)") { $info.Ahead = [int]$matches[1] }
                if ($bLine -match "behind (\d+)") { $info.Behind = [int]$matches[1] }
            }
            $info.ChangedCount = ($lines | Where-Object { $_ -and -not $_.StartsWith("## ") }).Count
        }
    } catch {}

    return $info
}

function Connect-GitHubRepo {
    param([string]$Url)

    if (-not $Url) {
        $Url = Read-Host "Enter GitHub Repository URL (HTTPS or SSH)"
    }
    $Url = $Url.Trim()

    if (-not $Url) {
        Write-Host "[!] No URL provided. Aborted." -ForegroundColor Yellow
        return
    }

    Write-Host "`n[+] Connecting project to GitHub repository: $Url" -ForegroundColor Cyan

    if (-not (Test-Path ".git")) {
        Write-Host "Initializing local Git repository..." -ForegroundColor Gray
        git init
    }

    # Configure origin remote
    $existingRemote = git remote get-url origin 2>$null
    if ($existingRemote) {
        Write-Host "Updating existing origin to: $Url" -ForegroundColor Gray
        git remote set-url origin $Url
    } else {
        Write-Host "Adding remote origin: $Url" -ForegroundColor Gray
        git remote add origin $Url
    }

    # Ensure main branch
    git branch -M main 2>$null

    Write-Host "[OK] Remote origin successfully linked to GitHub!" -ForegroundColor Green

    # Offer to commit and push existing files
    $syncNow = Read-Host "`nDo you want to stage, commit, and push all existing files now? (Y/n)"
    if ($syncNow -ne "n" -and $syncNow -ne "N") {
        $msg = Read-Host "Commit message (Default: 'Initial commit & project setup')"
        if (-not $msg) { $msg = "Initial commit & project setup" }
        Invoke-CommitPush -Message $msg
    }
}

function Clone-GitHubRepo {
    param([string]$Url, [string]$Dest)

    if (-not $Url) {
        $Url = Read-Host "Enter GitHub Repository URL to Clone"
    }
    $Url = $Url.Trim()

    if (-not $Url) {
        Write-Host "[!] No URL provided. Aborted." -ForegroundColor Yellow
        return
    }

    if (-not $Dest) {
        $repoName = ($Url.Split('/')[-1] -replace '\.git$', '')
        $Dest = "..\$repoName"
        $inputDest = Read-Host "Target destination path (Default: $Dest)"
        if ($inputDest) { $Dest = $inputDest }
    }

    Write-Host "`n[+] Cloning $Url into $Dest..." -ForegroundColor Cyan
    git clone $Url $Dest

    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] Successfully cloned repository!" -ForegroundColor Green
        $launch = Read-Host "`nOpen cloned project in Custom Embedded IDE now? (Y/n)"
        if ($launch -ne "n" -and $launch -ne "N") {
            Set-Location $Dest
            & "$PSScriptRoot\ide.cmd" -Browser
        }
    } else {
        Write-Host "[ERROR] Failed to clone repository. Check URL and credentials." -ForegroundColor Red
    }
}

function Invoke-CommitPush {
    param([string]$Message)

    if (-not $Message) {
        $Message = Read-Host "Enter commit message"
    }

    if (-not $Message) {
        $Message = "Update project files [$(Get-Date -Format 'yyyy-MM-dd HH:mm')]"
    }

    Write-Host "`n[+] Staging all changes..." -ForegroundColor Gray
    git add -A

    Write-Host "[+] Creating commit: `"$Message`"..." -ForegroundColor Gray
    git commit -m "$Message"

    $info = Get-RepoInfo
    $branch = if ($info.Branch) { $info.Branch } else { "main" }

    Write-Host "[+] Pushing to GitHub (origin/$branch)..." -ForegroundColor Cyan
    git push -u origin $branch

    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] All changes committed and pushed to GitHub successfully!" -ForegroundColor Green
    } else {
        Write-Host "[!] Push encountered an issue. Trying origin HEAD..." -ForegroundColor Yellow
        git push origin HEAD
    }
}

function Invoke-SyncPull {
    Write-Host "`n[+] Fetching and syncing with GitHub remote..." -ForegroundColor Cyan
    git fetch --all --prune
    $info = Get-RepoInfo
    $branch = if ($info.Branch) { $info.Branch } else { "main" }
    git pull origin $branch

    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] Workspace is fully synchronized with GitHub!" -ForegroundColor Green
    } else {
        Write-Host "[!] Pull returned non-zero code. Check for merge conflicts." -ForegroundColor Yellow
    }
}

function Show-StatusSummary {
    $info = Get-RepoInfo
    Write-Header "GITHUB WORKSPACE STATUS"
    $isRepoText = if ($info.IsRepo) { "YES" } else { "NO" }
    $isRepoColor = if ($info.IsRepo) { "Green" } else { "Red" }
    $remoteText = if ($info.RemoteUrl) { $info.RemoteUrl } else { "NOT CONNECTED" }
    $remoteColor = if ($info.RemoteUrl) { "Green" } else { "Yellow" }
    $changesColor = if ($info.ChangedCount -gt 0) { "Yellow" } else { "Green" }
    $aheadColor = if ($info.Ahead -gt 0) { "Yellow" } else { "Gray" }
    $behindColor = if ($info.Behind -gt 0) { "Yellow" } else { "Gray" }

    Write-Host "Repository Initialized : " -NoNewline; Write-Host $isRepoText -ForegroundColor $isRepoColor
    Write-Host "Connected GitHub Link  : " -NoNewline; Write-Host $remoteText -ForegroundColor $remoteColor
    Write-Host "Active Branch          : " -NoNewline; Write-Host $info.Branch -ForegroundColor Cyan
    Write-Host "Uncommitted Changes    : " -NoNewline; Write-Host $info.ChangedCount -ForegroundColor $changesColor
    Write-Host "Commits Ahead of Remote: " -NoNewline; Write-Host $info.Ahead -ForegroundColor $aheadColor
    Write-Host "Commits Behind Remote  : " -NoNewline; Write-Host $info.Behind -ForegroundColor $behindColor
    Write-Host "=========================================================" -ForegroundColor Cyan

    if ($info.ChangedCount -gt 0) {
        Write-Host "`nChanged Files in Workspace:" -ForegroundColor Yellow
        git status --short
    }
}

# --- Execution Entry Point ---
if (-not (Test-GitInstalled)) { exit 1 }

if ($Connect) {
    Connect-GitHubRepo -Url $Connect
    exit
}

if ($Clone) {
    Clone-GitHubRepo -Url $Clone -Dest $Destination
    exit
}

if ($CommitPush) {
    Invoke-CommitPush -Message $CommitPush
    exit
}

if ($Sync) {
    Invoke-SyncPull
    exit
}

if ($Status) {
    Show-StatusSummary
    exit
}

# Interactive Menu Dashboard
while ($true) {
    $info = Get-RepoInfo
    $remoteLabel = if ($info.RemoteUrl) { $info.RemoteUrl } else { "(Not Connected)" }
    $remoteLabelColor = if ($info.RemoteUrl) { "Green" } else { "Yellow" }
    $changedColor = if ($info.ChangedCount -gt 0) { "Yellow" } else { "Green" }

    Write-Header "GITHUB AUTOMATION CONTROL CENTER"
    Write-Host "Remote URL : " -NoNewline; Write-Host $remoteLabel -ForegroundColor $remoteLabelColor
    Write-Host "Branch     : " -NoNewline; Write-Host $info.Branch -ForegroundColor Cyan -NoNewline
    Write-Host "  |  Uncommitted: " -NoNewline; Write-Host $info.ChangedCount -ForegroundColor $changedColor -NoNewline
    Write-Host "  |  Ahead: " -NoNewline; Write-Host "$($info.Ahead) ^" -NoNewline
    Write-Host "  Behind: " -NoNewline; Write-Host "$($info.Behind) v"
    Write-Host "=========================================================" -ForegroundColor Cyan
    Write-Host "[1] Connect Current Project to GitHub Link" -ForegroundColor Yellow
    Write-Host "[2] Clone New GitHub Project by Link" -ForegroundColor Yellow
    Write-Host "[3] Auto-Commit & Push All Changes to GitHub" -ForegroundColor Yellow
    Write-Host "[4] Pull & Sync Latest Remote Changes" -ForegroundColor Yellow
    Write-Host "[5] View Detailed Status & Modified Files" -ForegroundColor Yellow
    Write-Host "[6] Open Repository on GitHub in Browser" -ForegroundColor Yellow
    Write-Host "[7] Launch Custom Embedded IDE Workbench" -ForegroundColor Yellow
    Write-Host "[0] Exit" -ForegroundColor Gray
    Write-Host "=========================================================" -ForegroundColor Cyan

    $choice = Read-Host "Select option (0-7)"
    switch ($choice) {
        "1" { Connect-GitHubRepo }
        "2" { Clone-GitHubRepo }
        "3" { Invoke-CommitPush }
        "4" { Invoke-SyncPull }
        "5" { Show-StatusSummary; Read-Host "`nPress Enter to continue..." }
        "6" {
            if ($info.RemoteUrl) {
                $browserUrl = $info.RemoteUrl -replace '\.git$', ''
                Start-Process $browserUrl
            } else {
                Write-Host "[!] No remote URL configured." -ForegroundColor Yellow
            }
        }
        "7" {
            Write-Host "Launching Custom Embedded IDE..." -ForegroundColor Green
            & "$PSScriptRoot\ide.cmd" -Browser
            exit
        }
        "0" { exit }
        default { Write-Host "Invalid option" -ForegroundColor Red }
    }
}
