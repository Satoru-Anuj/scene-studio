@echo off
setlocal
cd /d "%~dp0\..\..\.."
echo ============================================================
echo MUMBAI 3D - GEOGRAPHIC DATA BUILDER
echo ============================================================
where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher "py" was not found. Install Python 3.10 or later.
  pause
  exit /b 1
)
py -m pip install -r scripts\mumbai-data\requirements.txt
if errorlevel 1 (
  echo Could not install the data pipeline dependency.
  pause
  exit /b 1
)
py scripts\mumbai-data\build_mumbai.py %*
if errorlevel 1 (
  echo The data import did not complete. See the error above and try again later.
  pause
  exit /b 1
)
echo.
echo Data tiles were generated under public\mumbai-3d\data\tiles.
echo Restart the Vite server or commit/deploy the generated data.
pause
