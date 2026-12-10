@echo off
title DANAKU - CV. MURIH MAKMUR (Web Server Lokal)
cd /d "%~dp0"
start "" http://localhost:8789
node server.mjs
pause
