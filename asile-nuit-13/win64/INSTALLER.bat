@echo off
title ASILE - Nuit 13 - Installation
echo ============================================
echo   ASILE - Nuit 13 - Installation (Windows)
echo ============================================
echo.
if not exist "AsileNuit13.zip.001" goto erreur
if not exist "AsileNuit13.zip.002" goto erreur
echo [1/3] Assemblage des parties...
copy /b "AsileNuit13.zip.001" + "AsileNuit13.zip.002" "AsileNuit13.zip" >nul
if errorlevel 1 goto erreur
echo [2/3] Extraction du jeu (patientez 1 a 2 minutes)...
powershell -NoProfile -Command "Expand-Archive -Path 'AsileNuit13.zip' -DestinationPath '.' -Force"
if errorlevel 1 goto erreur
del "AsileNuit13.zip" >nul 2>&1
echo [3/3] Termine !
echo.
echo   Lance le jeu : AsileNuit13-win32-x64\AsileNuit13.exe
echo.
echo   NOTE : si Windows affiche "Windows a protege votre PC",
echo   clique "Informations complementaires" puis "Executer quand meme".
echo.
start "" "AsileNuit13-win32-x64\AsileNuit13.exe"
exit /b 0
:erreur
echo.
echo ERREUR : les deux fichiers AsileNuit13.zip.001 et .002 doivent etre
echo dans le meme dossier que ce INSTALLER.bat, puis relance-le.
pause
exit /b 1
