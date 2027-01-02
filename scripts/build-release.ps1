# Build clean release archives for agent-studio (excludes .git, studio-data, node_modules, dist)
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$Pkg = Get-Content (Join-Path $Root 'package.json') -Raw | ConvertFrom-Json
$Ver = $Pkg.version

$Dist = Join-Path $Root 'dist'
$StageRoot = Join-Path $Dist 'stage'
$StageApp = Join-Path $StageRoot 'agent-studio'

if (Test-Path $Dist) { Remove-Item $Dist -Recurse -Force }
New-Item -ItemType Directory -Force $StageApp | Out-Null

# 1. Copy clean runtime & docs files
$RootFiles = @('review-local.mjs', 'sidebar.mjs', 'desktop.mjs', 'start-sidebar.cmd', 'start-desktop.cmd', 'DESKTOP.md', 'server.mjs', 'agent.mjs', 'mcp.mjs', 'package.json', 'LICENSE', 'README.md', 'README.en.md', 'CONTRIBUTING.md', 'SPEC.md', 'AGENTS.md')
foreach ($f in $RootFiles) {
  $src = Join-Path $Root $f
  if (Test-Path $src) { Copy-Item $src (Join-Path $StageApp $f) -Force }
}

foreach ($d in @('lib', 'public', 'skills')) {
  $srcDir = Join-Path $Root $d
  if (Test-Path $srcDir) { Copy-Item $srcDir (Join-Path $StageApp $d) -Recurse -Force }
}

$ScriptsDst = Join-Path $StageApp 'scripts'
New-Item -ItemType Directory -Force $ScriptsDst | Out-Null
foreach ($sf in @('board.mjs', 'lint-board.mjs', 'review-test.mjs', 'assistant-test.mjs', 'housekeeping-test.mjs', 'collab-test.mjs', 'studio-ui-test.mjs', 'learning-test.mjs', 'isolation-test.mjs', 'runtime-test.mjs', 'test-instance.mjs', 'check-live.mjs', 'continuity-test.mjs', 'team-test.mjs', 'perf-protocol-test.mjs', 'report-test.mjs', 'library-test.mjs', 'v21-upgrade-test.mjs', 'wake-test.mjs', 'owned-edge-test.mjs', 'element-test.mjs', 'resize-test.mjs', 'review-edge-test.mjs', 'dock-guard-test.mjs', 'dock-test.mjs', 'check-connection.mjs', 'connection-check-test.mjs', 'connection-check-integration.mjs', 'art.mjs', 'seed-demo.mjs', 'lint.mjs', 'maintain-guides.mjs', 'maintain-guides-test.mjs', 'skills-mcp-guard.mjs', 'verify.mjs')) {
  $src = Join-Path $Root "scripts\$sf"
  if (Test-Path $src) { Copy-Item $src (Join-Path $ScriptsDst $sf) -Force }
}

$GuidesDst = Join-Path $StageApp 'docs/project-guides'
New-Item -ItemType Directory -Force $GuidesDst | Out-Null
Copy-Item (Join-Path $Root 'docs/project-guides/agent-fw0n.md') $GuidesDst

$ShotsDst = Join-Path $StageApp 'docs\screenshots'
New-Item -ItemType Directory -Force $ShotsDst | Out-Null
Copy-Item (Join-Path $Root 'docs\screenshots\*') $ShotsDst -Recurse -Force

# 2. Pack full runnable release archive
$AppZip = Join-Path $Dist "agent-studio-v$Ver.zip"
Compress-Archive -Path $StageApp -DestinationPath $AppZip -CompressionLevel Optimal

# 3. Pack standalone Skill archive
$SkillStage = Join-Path $StageRoot 'skill-pack\agent-studio'
New-Item -ItemType Directory -Force $SkillStage | Out-Null
Copy-Item (Join-Path $Root 'skills\agent-studio\*') $SkillStage -Recurse -Force
$SkillZip = Join-Path $Dist "agent-studio-skill-v$Ver.zip"
Compress-Archive -Path $SkillStage -DestinationPath $SkillZip -CompressionLevel Optimal

# 4. Generate SHA256SUMS.txt
$SumsFile = Join-Path $Dist 'SHA256SUMS.txt'
$Lines = @()
foreach ($z in @($AppZip, $SkillZip)) {
  $h = (Get-FileHash -Path $z -Algorithm SHA256).Hash.ToLowerInvariant()
  $name = Split-Path -Leaf $z
  $Lines += "$h  $name"
}
[System.IO.File]::WriteAllLines($SumsFile, $Lines, [System.Text.UTF8Encoding]::new($false))

# 5. Clean staging directory
Remove-Item $StageRoot -Recurse -Force

Get-ChildItem $Dist | ForEach-Object {
  Write-Output ("{0}  {1:N1} KB" -f $_.Name, ($_.Length / 1KB))
}
Get-Content $SumsFile
