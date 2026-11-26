# Laurel Companion: one-time installer
#
# Run this once from PowerShell:
#   powershell -ExecutionPolicy Bypass -File install-startup.ps1
#
# It does three things:
#   1. Starts the companion now (hidden, no console).
#   2. Adds a Startup shortcut so it runs automatically when you sign in.
#   3. Registers the `laurel-companion://` protocol so the admin "Launch
#      companion" button can start it on demand.
#
# After this, you never need to run `npm start` again.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$launcher = Join-Path $root 'start-companion.vbs'
$node = (Get-Command node -ErrorAction SilentlyContinue)

if (-not $node) {
    throw "Node.js was not found on PATH. Install Node 20+ from https://nodejs.org and run this again."
}
if (-not (Test-Path (Join-Path $root '.env'))) {
    Write-Warning "No .env found in $root. The first sign-in will use Google SSO in the companion browser window."
}
if (-not (Test-Path (Join-Path $root 'node_modules\ws'))) {
    Write-Host 'Installing companion dependencies...'
    Push-Location $root
    try { npm install } finally { Pop-Location }
}

# 1. Start now, hidden.
Start-Process -FilePath "$env:SystemRoot\System32\wscript.exe" -ArgumentList "`"$launcher`"" -WindowStyle Hidden

# 2. Startup shortcut.
$startup = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startup 'Laurel Companion.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "$env:SystemRoot\System32\wscript.exe"
$shortcut.Arguments = "`"$launcher`""
$shortcut.WorkingDirectory = $root
$shortcut.Description = 'Laurel Lawmatics companion'
$shortcut.Save()

# 3. Register the custom protocol used by the admin "Launch companion" button.
$commandKey = 'HKCU:\Software\Classes\laurel-companion\shell\open\command'
New-Item -Path $commandKey -Force | Out-Null
Set-Item -Path $commandKey -Value "`"$env:SystemRoot\System32\wscript.exe`" `"$launcher`""

Write-Host ''
Write-Host 'Laurel Companion installed.' -ForegroundColor Green
Write-Host "  Startup shortcut: $shortcutPath"
Write-Host '  Protocol:         laurel-companion://start'
Write-Host ''
Write-Host 'It is running now. In admin, click Connect. The first action opens'
Write-Host 'a companion browser window; sign in with Google there once, including'
Write-Host 'the one-time verification code. The persistent profile reuses that'
Write-Host 'session on later runs.'
