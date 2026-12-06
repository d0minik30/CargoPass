@echo off
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0ocr.ps1" %*
set "ocr_exit=%errorlevel%"
if "%~1"=="" pause
exit /b %ocr_exit%

