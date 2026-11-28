@echo off
setlocal

if not "%~2"=="" (
    echo Utilisation : scripts\seed-categories.bat [UID]
    exit /b 2
)

pushd "%~dp0..\app"
if errorlevel 1 (
    echo Impossible d'ouvrir le dossier app.
    pause
    exit /b 1
)

set "FIRESTORE_EMULATOR_HOST=127.0.0.1:8080"
set "FIREBASE_PROJECT_ID=todo-d580e"
set "GCLOUD_PROJECT=%FIREBASE_PROJECT_ID%"
set "GOOGLE_APPLICATION_CREDENTIALS="

if not exist "node_modules\.bin\tsx.cmd" (
    echo Dependances manquantes. Dans le dossier app, executez :
    echo npm i -D firebase-admin tsx
    set "SEED_EXIT_CODE=1"
    goto finish
)

if not exist "scripts\seed-categories.ts" (
    echo Le fichier app\scripts\seed-categories.ts est introuvable.
    set "SEED_EXIT_CODE=1"
    goto finish
)

echo Projet : %FIREBASE_PROJECT_ID%
echo Emulateur Firestore : %FIRESTORE_EMULATOR_HOST%
echo L'emulateur doit deja etre demarre dans un autre terminal.
echo.

call "node_modules\.bin\tsx.cmd" "scripts\seed-categories.ts" %*
set "SEED_EXIT_CODE=%ERRORLEVEL%"

if not "%SEED_EXIT_CODE%"=="0" echo Echec du seed. Verifiez le message ci-dessus et que l'emulateur est demarre.

:finish
popd
pause
exit /b %SEED_EXIT_CODE%
