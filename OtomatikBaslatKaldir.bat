@echo off
title GokturkSub Dublaj Otomatik Baslatmayi Kaldir
set "VBS_PATH=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\GokturkSubDublaj.vbs"
if exist "%VBS_PATH%" (
    del "%VBS_PATH%"
    echo [OK] Otomatik baslatma kaldirildi.
) else (
    echo Otomatik baslatma zaten kurulu degil.
)
pause
