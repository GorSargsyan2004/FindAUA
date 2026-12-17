@echo off
cd /d "%~dp0"
REM This alternate launcher keeps Command Prompt open even after FindAUA exits.
cmd.exe /k call "%~dp0START_FINDAUA.bat"
