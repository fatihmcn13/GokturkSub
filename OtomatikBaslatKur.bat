@echo off
title GokturkSub Dublaj Otomatik Baslatma Kurulumu
cd /d "%~dp0"

set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "VBS_PATH=%STARTUP_DIR%\GokturkSubDublaj.vbs"
set "SERVER_PY=%~dp0dubbing_server\server.py"

echo Set WshShell = CreateObject("WScript.Shell") > "%VBS_PATH%"
echo WshShell.Run "pythonw ""%SERVER_PY%""", 0, False >> "%VBS_PATH%"

echo.
echo [OK] GokturkSub Neural Dublaj sunucusu Windows baslangicina SESSIZ olarak eklendi!
echo Artik siyah pencere acilmadan her zaman arka planda otomatik calisacak.
echo.
echo Simdi arka planda sessizce baslatiliyor...
wscript "%VBS_PATH%"
echo [OK] Baslatildi! Bu pencereyi kapatabilirsiniz.
pause
