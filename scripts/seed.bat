@echo off
setlocal

pushd "%~dp0..\app"
if errorlevel 1 (
    echo Impossible d'ouvrir le dossier app.
    pause
    exit /b 1
)

set "FIRESTORE_EMULATOR_HOST=127.0.0.1:8080"
set "FIREBASE_PROJECT_ID=todo-d580e"
set "GCLOUD_PROJECT=%FIREBASE_PROJECT_ID%"

if not exist "node_modules\.bin\tsx.cmd" (
    echo Dependances manquantes. Dans le dossier app, executez :
    echo npm i -D firebase-admin tsx
    set "SEED_EXIT_CODE=1"
    goto finish
)

if not exist "scripts\seed.ts" (
    echo Le fichier app\scripts\seed.ts est introuvable.
    set "SEED_EXIT_CODE=1"
    goto finish
)

echo Projet : %FIREBASE_PROJECT_ID%
echo Emulateur Firestore : %FIRESTORE_EMULATOR_HOST%
echo L'emulateur doit deja etre demarre dans un autre terminal.
echo.

call "node_modules\.bin\tsx.cmd" "scripts\seed.ts"
set "SEED_EXIT_CODE=%ERRORLEVEL%"

if not "%SEED_EXIT_CODE%"=="0" echo Echec du seed. Verifiez le message ci-dessus et que l'emulateur est demarre.

:finish
popd
pause
exit /b %SEED_EXIT_CODE%
