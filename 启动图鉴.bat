@echo off
chcp 65001 >nul
title 万界宠物图鉴
echo 正在启动万界宠物图鉴...
echo 浏览器访问 http://127.0.0.1:8080
start "" http://127.0.0.1:8080
node "%~dp0scripts\serve.mjs"
pause
