@echo off
REM ============================================================
REM  KLUP yerel sunuculari: backend (8000) + frontend (5173)
REM  Kullanim: cift tikla. Iki ayri pencere acilir.
REM  Kapatmak icin: durdur.bat  (veya pencerelerde CTRL+C)
REM  NOT: sunucular zaten calisiyorsa tekrar basma (port cakismasi olur).
REM ============================================================
start "KLUP Backend (8000)" cmd /k "cd /d %~dp0backend && python -m uvicorn app.main:app --port 8000"
start "KLUP Frontend (5173)" cmd /k "cd /d %~dp0frontend && npm run dev"
echo.
echo Pencereler acildi. Adresler:
echo   Backend saglik: http://localhost:8000/health
echo   Site:           http://localhost:5173
echo.
echo Bu pencereyi kapatabilirsin.
pause
