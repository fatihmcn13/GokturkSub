@echo off
title GokturkSub Neural Dublaj Sunucusu
cd /d "%~dp0"
echo GokturkSub Microsoft Neural TTS sunucusu baslatiliyor...
python dubbing_server\server.py
pause
