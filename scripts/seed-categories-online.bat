@echo off
setlocal

if not "%~3"=="" (
    echo Utilisation : scripts\seed-categories-online.bat "C:\chemin\cle-firebase.json" [UID]
    exit /b 2
)

if "%~1"=="" (
    echo Utilisation : scripts\seed-categories-online.bat "C:\chemin\cle-firebase.json" [UID]
    exit /b 2
)

set "GOOGLE_APPLICATION_CREDENTIALS=%~f1"
if not exist "%GOOGLE_APPLICATION_CREDENTIALS%" (
    echo Fichier de cle Admin introuvable.
    exit /b 1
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

set "FIRESTORE_EMULATOR_HOST="
set "FIREBASE_PROJECT_ID=todo-d580e"
set "GCLOUD_PROJECT=%FIREBASE_PROJECT_ID%"

rem Le script utilise un UID optionnel passe en argument.
set "SEED_UID="

if not exist "node_modules\.bin\tsx.cmd" (
    echo Dependances manquantes. Dans le dossier app, executez :
    echo npm install
    set "SEED_EXIT_CODE=1"
    goto finish
)

if not exist "scripts\seed-categories.ts" (
    echo Le fichier app\scripts\seed-categories.ts est introuvable.
    set "SEED_EXIT_CODE=1"
    goto finish
)

echo Destination : Firestore EN LIGNE
echo Projet : %FIREBASE_PROJECT_ID%
echo Initialisation des categories manquantes des profils users existants.
echo.

call "node_modules\.bin\tsx.cmd" "scripts\seed-categories.ts" "%~2"
set "SEED_EXIT_CODE=%ERRORLEVEL%"
if not "%SEED_EXIT_CODE%"=="0" echo Echec du seed. Consultez le message ci-dessus.

:finish
popd
exit /b %SEED_EXIT_CODE%
