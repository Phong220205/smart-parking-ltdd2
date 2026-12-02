@echo off
REM ============================================================================
REM  CHAY DU AN SMART PARKING - CLOUD (Render)
REM  Double-click file nay de chay. Nhan Ctrl+C trong cua so nay de dung.
REM ============================================================================
setlocal
cd /d "%~dp0"

echo.
echo  ============================================================
echo   SMART PARKING - BAI DO XE THONG MINH (LTDD2)
echo   Che do: CLOUD (Render) + Simulator thiet bi that
echo  ============================================================
echo.

where python >nul 2>&1
if errorlevel 1 (
  echo  [LOI] Khong tim thay Python trong PATH.
  echo        Cai Python 3.10+ tu https://python.org
  echo.
  pause
  exit /b 1
)

python run_project.py %*

echo.
echo  Da ket thuc.
pause
