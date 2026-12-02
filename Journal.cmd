@echo off
rem Your real journal, for Windows: double-click this file to start it, or run `.\Journal.cmd <command>` in
rem PowerShell (start, stop, backup, list, restore <name>, status). It runs scripts/journal.sh in Git Bash;
rem docs/DEVELOPMENT.md section 8 explains what that does.
rem Git Bash is called by its full path: plain `bash` can be WSL's bash.exe in C:\Windows\System32 instead.
setlocal
set "GITBASH=%ProgramFiles%\Git\bin\bash.exe"
if not exist "%GITBASH%" (
    echo Git Bash wasn't found at "%GITBASH%". Install Git for Windows from https://git-scm.com/download/win
    pause
    exit /b 1
)
rem From the repo root, so the script gets a relative path with forward slashes.
cd /d "%~dp0"
set "COMMAND=%~1"
if "%COMMAND%"=="" set "COMMAND=start"
"%GITBASH%" scripts/journal.sh %COMMAND% %2
rem A double-click opens a window that closes at the end; keep it open so the last message can be read.
if "%~1"=="" pause
