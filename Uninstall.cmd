@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
py -3 -I -c "import sys;sys.exit(sys.version_info[:2] < (3,8))" >nul 2>&1
if not errorlevel 1 (
  py -3 -I -X utf8 setup_wps.py uninstall
) else (
  python -I -c "import sys;sys.exit(sys.version_info[:2] < (3,8))" >nul 2>&1
  if errorlevel 1 (
    echo Python 3.8+ required. Install Python from python.org and enable PATH.
    popd
    if not defined LS_TEST pause
    exit /b 1
  )
  python -I -X utf8 setup_wps.py uninstall
)
set "rc=%errorlevel%"
popd
if not defined LS_TEST pause
exit /b %rc%
