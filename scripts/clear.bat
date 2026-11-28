@echo off
setlocal

if "%~1"=="" (
    echo Utilisation : scripts\clear.bat collection-ou-document [autre-cible ...]
    echo Exemple : scripts\clear.bat periodes
    echo Exemple : scripts\clear.bat periodes/journaliere
    exit /b 2
)

where node >nul 2>&1
if errorlevel 1 (
    echo Node.js est introuvable. Installez Node.js avant de relancer ce script.
    exit /b 1
)

pushd "%~dp0..\app"
if errorlevel 1 (
    echo Impossible d'ouvrir le dossier app.
    exit /b 1
)

set "FIRESTORE_EMULATOR_HOST=127.0.0.1:8080"
set "FIREBASE_PROJECT_ID=todo-d580e"
set "GCLOUD_PROJECT=%FIREBASE_PROJECT_ID%"
set "GOOGLE_APPLICATION_CREDENTIALS="

if not exist "node_modules\.bin\tsx.cmd" (
    echo Dependances manquantes. Dans le dossier app, executez :
    echo npm install
    set "CLEAR_EXIT_CODE=1"
    goto finish
)

if not exist "scripts\clear.ts" (
    echo Le fichier app\scripts\clear.ts est introuvable.
    set "CLEAR_EXIT_CODE=1"
    goto finish
)

echo Destination : emulateur Firestore LOCAL
echo Projet : %FIREBASE_PROJECT_ID%
echo Emulateur Firestore : %FIRESTORE_EMULATOR_HOST%
echo L'emulateur doit deja etre demarre dans un autre terminal.
echo.

call "node_modules\.bin\tsx.cmd" "scripts\clear.ts" %*
set "CLEAR_EXIT_CODE=%ERRORLEVEL%"
if not "%CLEAR_EXIT_CODE%"=="0" echo Echec du nettoyage. Consultez le message ci-dessus.

:finish
popd
exit /b %CLEAR_EXIT_CODE%
