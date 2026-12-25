@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0src\server.ps1"
if errorlevel 1 pause
