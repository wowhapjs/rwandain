#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/../.."
ROOT="$PWD"
PROJECT="gen-lang-client-0751771007"
DB="ai-studio-7b4e4fc7-4047-4230-b551-ac54da059394"
BASE_HASH="feacabfad638ad4c3753baa4e2c8c5f262f875c6"
NEW_HASH="8720ead8b682019f0a8b509a1ed5d331fe9d862f"
MODE="${1:---test-only}"
[[ "$MODE" == --test-only || "$MODE" == --deploy ]] || { echo 'Usage: bash verify-and-deploy.sh [--test-only|--deploy]'; exit 2; }
for x in git node npm java firebase; do command -v "$x" >/dev/null || { echo "Missing $x"; exit 1; }; done
[[ "$(git hash-object firestore.rules)" == "$NEW_HASH" ]]
[[ "$(git hash-object tests/firestore-rules/baseline.rules)" == "$BASE_HASH" ]]
T=$(mktemp -d); trap 'rm -rf -- "$T"' EXIT
cp firestore.rules "$T/"; mkdir "$T/tests"; cp tests/firestore-rules/{regression.cjs,baseline.rules} "$T/tests/"; cp tests/firestore-rules/emulator.json "$T/firebase.json"; cp tests/firestore-rules/package.json "$T/package.json"
(cd "$T"; npm install --no-audit --no-fund --ignore-scripts; firebase emulators:exec --only firestore --project demo-rwandain-draft-submit --config firebase.json 'node tests/regression.cjs')
echo "Emulator tests passed."
[[ "$MODE" == --deploy ]] || exit 0
for x in curl jq gcloud; do command -v "$x" >/dev/null; done
# Ensure the repository is updated first to prevent the same regression.
curl -fsSL "https://raw.githubusercontent.com/wowhapjs/rwandain/main/firestore.rules" -o "$T/github.rules"
[[ "$(git hash-object "$T/github.rules")" == "$NEW_HASH" ]] || { echo 'GitHub main does not contain the exact patched rules. Commit firestore.rules first; no deploy.'; exit 1; }
API="https://firebaserules.googleapis.com/v1"
AUTH="Authorization: Bearer $(gcloud auth print-access-token)"
RELEASE="$API/projects/$PROJECT/releases/cloud.firestore/$DB"
OLD=$(curl -fsS -H "$AUTH" "$RELEASE" | jq -er '.rulesetName')
mkdir -p "$HOME/rwandain-rules-backups"
BACKUP="$HOME/rwandain-rules-backups/rules-backup-$(date -u +%Y%m%d-%H%M%S).json"
curl -fsS -H "$AUTH" "$API/$OLD" -o "$BACKUP"
jq -jr '.source.files[]|select(.name=="firestore.rules")|.content' "$BACKUP" > "$T/active.rules"
ACTIVE_HASH=$(git hash-object "$T/active.rules")
if [[ "$ACTIVE_HASH" == "$NEW_HASH" ]]; then echo 'Already deployed; exact GitHub match.'; exit 0; fi
[[ "$ACTIVE_HASH" == "$BASE_HASH" ]] || { echo "Unexpected active rules hash: $ACTIVE_HASH. Backup saved; no deploy."; exit 1; }
# The emulator project config is never used for production.
mkdir "$T/deploy"; cp firestore.rules "$T/deploy/"
printf '{"firestore":[{"database":"%s","rules":"firestore.rules"}]}\n' "$DB" > "$T/deploy/firebase.json"
(cd "$T/deploy"; firebase deploy --project "$PROJECT" --only "firestore:$DB")
NEW=$(curl -fsS -H "$AUTH" "$RELEASE" | jq -er '.rulesetName')
curl -fsS -H "$AUTH" "$API/$NEW" | jq -jr '.source.files[]|select(.name=="firestore.rules")|.content' > "$T/deployed.rules"
cmp -s firestore.rules "$T/deployed.rules" || { echo 'ERROR: active rule content differs; review release and backup.'; exit 1; }
echo "SUCCESS: Deployed rules match GitHub rules. Backup: $BACKUP"
