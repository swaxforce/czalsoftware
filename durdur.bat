@echo off
setlocal
REM ============================================================
REM  KLUP yerel sunuculari durdurur: 8000 ve 5173 portlarini
REM  dinleyen islemleri bulup kapatir. Kullanim: cift tikla.
REM ============================================================
call :kapat 8000
call :kapat 5173
echo Tamamlandi.
pause
exit /b

:kapat
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%1 " ^| findstr "LISTENING"') do (
  echo %1 portundaki islem kapatiliyor (PID %%a)...
  taskkill /PID %%a /F >nul 2>&1
)
exit /b
