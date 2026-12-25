@echo off
title Insights for PRTG
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-Dashboard.ps1" %*
if errorlevel 1 pause
