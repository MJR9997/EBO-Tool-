@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
title EBO Studio - Local PC
if exist "%~dp0runtime\node.exe" (
  "%~dp0runtime\node.exe" "%~dp0scripts\start-local.mjs"
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo The bundled Node runtime is missing.
    echo Extract the complete EBO-Studio-Windows-x64.zip package first.
    pause
    exit /b 1
  )
  node "%~dp0scripts\start-local.mjs"
)
if errorlevel 1 (
  echo.
  echo EBO Studio could not start. Please keep the message above for troubleshooting.
  pause
  exit /b 1
)
endlocal
