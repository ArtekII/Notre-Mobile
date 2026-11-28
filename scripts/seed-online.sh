#!/usr/bin/env sh
set -eu

if [ "$#" -ne 1 ]; then
    echo 'Utilisation : sh scripts/seed-online.sh "/chemin/cle-firebase.json"' >&2
    exit 2
fi

if [ ! -f "$1" ]; then
    echo "Fichier de cle Admin introuvable." >&2
    exit 1
fi

# Resoudre le chemin avant de se placer dans app.
KEY_PATH="$(CDPATH= cd -- "$(dirname -- "$1")" && pwd)/$(basename -- "$1")"
if command -v cygpath >/dev/null 2>&1; then
    KEY_PATH=$(cygpath -w "$KEY_PATH")
fi
export GOOGLE_APPLICATION_CREDENTIALS="$KEY_PATH"

if ! command -v node >/dev/null 2>&1; then
    echo "Node.js est introuvable. Installez Node.js avant de relancer ce script." >&2
    exit 1
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR/../app"

unset FIRESTORE_EMULATOR_HOST
export FIREBASE_PROJECT_ID="todo-d580e"
export GCLOUD_PROJECT="$FIREBASE_PROJECT_ID"

# Initialiser uniquement les periodes, sans reutiliser un UID local.
unset SEED_UID

if [ ! -f "node_modules/.bin/tsx" ]; then
    echo "Dependances manquantes. Dans le dossier app, executez :" >&2
    echo "npm install" >&2
    exit 1
fi

if [ ! -f "scripts/seed.ts" ]; then
    echo "Le fichier app/scripts/seed.ts est introuvable." >&2
    exit 1
fi

echo "Destination : Firestore EN LIGNE"
echo "Projet : $FIREBASE_PROJECT_ID"
echo "Initialisation de la collection periodes."
echo

exec sh "node_modules/.bin/tsx" "scripts/seed.ts"
