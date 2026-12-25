@echo off
chcp 65001 >nul
cd /d "%~dp0"
where python >nul 2>nul || (echo [!] 找不到 Python，請先安裝 Python 3 ^(python.org^) & pause & exit /b)
python -c "import PIL, win32clipboard" 2>nul || (echo 第一次使用，安裝必要套件中... & python -m pip install --quiet pillow pywin32)
start "" pythonw "desktop\allan_capture.pyw"
