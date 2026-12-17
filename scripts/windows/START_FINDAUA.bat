@echo off
setlocal
cd /d "%~dp0..\.."
title FindAUA - Local Website Server
color 0B
echo ============================================
echo          FindAUA - Start Website
echo ============================================
echo.
echo Starting from: %CD%
echo.
set "NODE=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NODE=%ProgramFiles%\nodejs\node.exe"
  ) else (
    echo ERROR: Node.js is not found.
    echo Install Node.js version 22.13 or newer from https://nodejs.org/
    echo Then reopen this launcher.
    goto :END
  )
)
"%NODE%" -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22 || (a===22 && b>=13) ? 0 : 1)"
if errorlevel 1 (
  echo ERROR: Requires Node.js 22.13 or newer.
  "%NODE%" --version
  goto :END
)
echo Node.js version:
"%NODE%" --version
echo.
echo No npm install or image library is required.
echo Website: http://localhost:5173
echo Leave this window open. Use Ctrl+C to stop.
echo.
"%NODE%" server.mjs
set "RC=%ERRORLEVEL%"
echo.
echo Server exited with error code %RC%.
echo If you see an error above, copy it to share for debugging.
:END
echo.
echo This window stays open until you press a key.
pause >nul
endlocal
