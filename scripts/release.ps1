# release.ps1 — dsh-turn-tools 发布脚本（GitHub 与 npm 同版本一致）
# 用法（任意目录执行）：
#   powershell -File scripts/release.ps1 -Bump patch [-NpmToken npm_xxx] [-SkipPush] [-SkipPublish]
# 顺序：npm version（提交+打 tag）→ 推送 GitHub → npm publish（tag 与 npm 版本一一对应）
param(
  [ValidateSet('patch', 'minor', 'major')][string]$Bump = 'patch',
  [string]$NpmToken,
  [switch]$SkipPush,
  [switch]$SkipPublish
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 1) 版本：npm version 修改 package.json 并以 vX.Y.Z 打 tag
npm version $Bump
if ($LASTEXITCODE -ne 0) { throw "npm version failed (exit $LASTEXITCODE)" }

# 2) 推送 GitHub（含 tag）
if (-not $SkipPush) {
  git push origin main
  git push origin --tags
  if ($LASTEXITCODE -ne 0) { throw 'git push failed' }
}

# 3) 发布 npm（token 只进临时 npmrc，发布后删除）
if (-not $SkipPublish) {
  $cfg = $null
  if ($NpmToken) {
    $cfg = Join-Path $env:TEMP ('npm-release-' + [guid]::NewGuid().ToString('N') + '.npmrc')
    Set-Content -Path $cfg -Value "//registry.npmjs.org/:_authToken=$NpmToken" -NoNewline
  }
  try {
    if ($cfg) { npm publish --userconfig $cfg --access public } else { npm publish --access public }
    if ($LASTEXITCODE -ne 0) { throw "npm publish failed (exit $LASTEXITCODE)" }
  } finally {
    if ($cfg -and (Test-Path $cfg)) { Remove-Item $cfg -Force }
  }
}

$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
Write-Host "release done: dsh-turn-tools@$version"
