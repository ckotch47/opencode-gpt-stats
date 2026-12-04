# Install or update opencode-gpt-stats for the current Windows user.
#
#   .\install.ps1
#   .\install.ps1 -Uninstall
#   .\install.ps1 -Target 'D:\opencode\plugins'
#
# Uses HTTPS, so it works on a fresh machine without an SSH key.

[CmdletBinding()]
param(
    [switch]$Uninstall,
    [string]$Repo = "https://github.com/ckotch47/opencode-gpt-stats.git",
    [string]$Target
)

$ErrorActionPreference = "Stop"

if (-not $Target) {
    $base = if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { Join-Path $env:USERPROFILE ".config" }
    $plugins = Join-Path $base "opencode\plugins"
    $Target = Join-Path $plugins "opencode-gpt-stats"
} else {
    $plugins = Split-Path $Target -Parent
}

if ($Uninstall) {
    if (-not (Test-Path $Target)) {
        Write-Host "Nothing to remove: $Target"
        exit 0
    }
    Remove-Item -Recurse -Force $Target
    Write-Host "Removed $Target"
    Write-Host "Reload plugins in OpenCode Desktop (Settings > Extensions > Plugins)."
    exit 0
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "git is required: https://git-scm.com/downloads"
}

if (Test-Path (Join-Path $Target ".git")) {
    Write-Host "Updating $Target"
    git -C $Target pull --ff-only
} elseif (Test-Path $Target) {
    throw "$Target exists but is not a git checkout. Move it away first."
} else {
    Write-Host "Cloning into $Target"
    New-Item -ItemType Directory -Force -Path $plugins | Out-Null
    git clone --depth 1 $Repo $Target
}

foreach ($file in @("gui-experimental.cjs", "package.json")) {
    if (-not (Test-Path (Join-Path $Target $file))) {
        throw "$Target\$file is missing, the checkout is incomplete"
    }
}

@"

Installed: $Target
Plugin id: opencode-gpt-stats (taken from package.json, the folder name does not matter)

Next:
  1. Open OpenCode Desktop.
  2. Settings > Extensions > Plugins > opencode-gpt-stats > Reload
     (or restart Desktop).
  3. Make sure Codex is signed in on this machine: %USERPROFILE%\.codex\auth.json
     (set CODEX_HOME if Codex uses another directory).

The limits pill appears above the composer. Use /quota for details and to
choose where the limits are shown.
"@ | Write-Host
