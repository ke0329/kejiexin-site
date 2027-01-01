@echo off
chcp 65001 >nul
echo 正在启动本地交互大头照服务 http://127.0.0.1:8765/ ...
start "" http://127.0.0.1:8765/
powershell -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8765 -Root "%~dp0."
