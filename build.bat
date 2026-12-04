@echo off
rem ---------------------------------------------------------------------------
rem  Builds the Tube desktop app and its installer on Windows.
rem
rem    1. a private virtualenv with pywebview + yt-dlp + PyInstaller   (.venv-build\)
rem       and QuickJS-NG (bin\qjs.exe, about 2 MB), the JS runtime yt-dlp needs for YouTube
rem    2. PyInstaller  gives  dist\Tube\Tube.exe         (runs as-is, no Python needed)
rem    3. Inno Setup   gives  dist\installer\Tube-Setup-1.0.0.exe
rem
rem  Needs: Python 3.10-3.13 (python.org build, "py" launcher)  and  Inno Setup 6 (for step 3).
rem  Usage: build.bat            full build
rem         build.bat noinstaller  skip step 3
rem ---------------------------------------------------------------------------
setlocal EnableExtensions
cd /d "%~dp0"

rem ---- pick a Python that pythonnet supports (pywebview's Windows backend needs it)
set "PY="
for %%V in (3.13 3.12 3.11 3.10) do (
  if not defined PY ( py -%%V -c "import sys" >nul 2>&1 && set "PY=py -%%V" )
)
if not defined PY ( python -c "import sys; sys.exit(0 if (3,10)<=sys.version_info[:2]<=(3,13) else 1)" >nul 2>&1 && set "PY=python" )
if not defined PY (
  echo [x] Python 3.10 - 3.13 not found. Install it from https://www.python.org/downloads/windows/
  exit /b 1
)
echo [1/3] Using %PY%

if not exist ".venv-build\Scripts\python.exe" (
  %PY% -m venv .venv-build || exit /b 1
)
set "VPY=.venv-build\Scripts\python.exe"
"%VPY%" -m pip install --upgrade pip >nul
"%VPY%" -m pip install -r packaging\requirements-build.txt || exit /b 1

rem ---- QuickJS-NG for yt-dlp (bundled into the app)
if not exist "bin\qjs.exe" (
  echo       downloading QuickJS-NG v0.18.0...
  if not exist "bin" mkdir "bin"
  curl -sSL -o "bin\qjs.exe" "https://github.com/quickjs-ng/quickjs/releases/download/v0.18.0/qjs-windows-x86_64.exe" || exit /b 1
)
"bin\qjs.exe" -e "1" >nul 2>&1 || (
  echo [x] bin\qjs.exe doesn't run. Delete it and run build.bat again.
  exit /b 1
)

echo [2/3] PyInstaller
rem PyInstaller's scratch files go to %TEMP% so they don't clutter the project (or get synced by Google Drive).
set "WORK=%TEMP%\tube-pyinstaller"
if exist "%WORK%" rmdir /s /q "%WORK%"
if exist "build" rmdir /s /q "build"
if exist "dist\Tube" rmdir /s /q "dist\Tube"
"%VPY%" -m PyInstaller --noconfirm --clean --distpath dist --workpath "%WORK%" packaging\tube.spec || exit /b 1
rmdir /s /q "%WORK%" >nul 2>&1

rem Sanity check: a real Tube.exe is a few MB.
set "EXESIZE=0"
for %%F in ("dist\Tube\Tube.exe") do set "EXESIZE=%%~zF"
if %EXESIZE% LSS 1000000 (
  echo.
  echo [x] dist\Tube\Tube.exe is missing or only %EXESIZE% bytes.
  echo     Check Windows Security ^> Virus ^& threat protection ^> Protection history, then run build.bat again.
  exit /b 1
)
echo       Built: dist\Tube\Tube.exe  [%EXESIZE% bytes]

if /i "%~1"=="noinstaller" goto :done

echo [3/3] Inno Setup
if not exist "packaging\MicrosoftEdgeWebview2Setup.exe" (
  echo       downloading the WebView2 bootstrapper...
  curl -sSL -o "packaging\MicrosoftEdgeWebview2Setup.exe" "https://go.microsoft.com/fwlink/p/?LinkId=2124703" || exit /b 1
)
set "ISCC="
for %%P in ("%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" "%ProgramFiles%\Inno Setup 6\ISCC.exe" "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe") do (
  if not defined ISCC if exist %%P set "ISCC=%%~P"
)
if not defined ISCC ( where iscc >nul 2>&1 && set "ISCC=iscc" )
if not defined ISCC (
  echo [!] Inno Setup 6 not found - get it from https://jrsoftware.org/isdl.php
  echo     The app itself is ready in dist\Tube\. Re-run build.bat afterwards for the installer.
  goto :done
)
"%ISCC%" /Qp packaging\tube.iss || exit /b 1
echo       Built: dist\installer\

:done
echo.
echo Done.  Run:  dist\Tube\Tube.exe     Share:  dist\installer\Tube-Setup-*.exe
if exist "dist\installer" ( start "" explorer "dist\installer" ) else ( start "" explorer "dist\Tube" )
endlocal
