#!/usr/bin/env sh
set -eu

if [ "$#" -gt 1 ]; then
    echo "Utilisation : sh scripts/seed-categories.sh [UID]" >&2
    exit 2
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR/../app"

export FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
export FIREBASE_PROJECT_ID="todo-d580e"
export GCLOUD_PROJECT="$FIREBASE_PROJECT_ID"
unset GOOGLE_APPLICATION_CREDENTIALS

if ! command -v node >/dev/null 2>&1; then
    echo "Node.js est introuvable. Installez Node.js avant de relancer ce script." >&2
    exit 1
fi

if [ ! -f "node_modules/.bin/tsx" ]; then
    echo "Dependances manquantes. Dans le dossier app, executez :" >&2
    echo "npm i -D firebase-admin tsx" >&2
    exit 1
fi

if [ ! -f "scripts/seed-categories.ts" ]; then
    echo "Le fichier app/scripts/seed-categories.ts est introuvable." >&2
    exit 1
fi

echo "Projet : $FIREBASE_PROJECT_ID"
echo "Emulateur Firestore : $FIRESTORE_EMULATOR_HOST"
echo "L'emulateur doit deja etre demarre dans un autre terminal."
echo

exec sh "node_modules/.bin/tsx" "scripts/seed-categories.ts" "$@"
