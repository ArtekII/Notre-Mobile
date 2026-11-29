#!/usr/bin/env sh
set -eu

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
    echo 'Utilisation : sh scripts/seed-categories-online.sh "/chemin/cle-firebase.json" [UID]' >&2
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
shift

if ! command -v node >/dev/null 2>&1; then
    echo "Node.js est introuvable. Installez Node.js avant de relancer ce script." >&2
    exit 1
fi

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR/../app"

unset FIRESTORE_EMULATOR_HOST
export FIREBASE_PROJECT_ID="todo-d580e"
export GCLOUD_PROJECT="$FIREBASE_PROJECT_ID"

# Le script utilise un UID optionnel passe en argument.
unset SEED_UID

if [ ! -x "node_modules/.bin/tsx" ]; then
    echo "Dependances manquantes ou invalides. Dans le dossier app, executez :" >&2
    echo "rm -rf node_modules && npm install" >&2
    exit 1
fi

if [ ! -f "scripts/seed-categories.ts" ]; then
    echo "Le fichier app/scripts/seed-categories.ts est introuvable." >&2
    exit 1
fi

echo "Destination : Firestore EN LIGNE"
echo "Projet : $FIREBASE_PROJECT_ID"
echo "Initialisation des categories globales."
echo

exec "./node_modules/.bin/tsx" "scripts/seed-categories.ts" "$@"
