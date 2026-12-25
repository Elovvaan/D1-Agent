@echo off
cd /d "%~dp0"
node scripts\start-local-operations.mjs
if errorlevel 1 pause
