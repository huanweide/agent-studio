@echo off
cd /d "%~dp0"
node sidebar.mjs --open
if errorlevel 1 pause
