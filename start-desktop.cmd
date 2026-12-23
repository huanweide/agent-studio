@echo off
setlocal
cd /d "%~dp0"
set "PORT=8793"
if not defined STUDIO_CODEX_MODEL set "STUDIO_CODEX_MODEL=gpt-5.6-luna"
set "HOST=127.0.0.1"
set "STUDIO_DATA=%CD%\desktop-data"
set "STUDIO_CODEX_ROOT="
set /p "STUDIO_CODEX_ROOT=Project folder (absolute path, without quotes): "
if not defined STUDIO_CODEX_ROOT exit /b 1
node desktop.mjs
pause
