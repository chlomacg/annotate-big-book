#!/bin/bash
set -eo pipefail

fail() {
  echo "Publish failed: $1" >&2
  exit 1
}

npm run build || fail "the web app did not build. Nothing on the server was changed."
. ../.env || fail "could not read ../.env"
[ -n "$SSHPASS" ] && [ -n "$IONOS_USERNAME" ] && [ -n "$IONOS_SERVER" ] ||
  fail "SSHPASS, IONOS_USERNAME and IONOS_SERVER must all be set in ../.env"
export SSHPASS

sshpass -e ssh "$IONOS_USERNAME"@"$IONOS_SERVER" -t 'rm -rf /home/www/web/assets/*' ||
  fail "could not clear the old assets on the server."
sshpass -e scp -r dist/* "$IONOS_USERNAME@$IONOS_SERVER":/home/www/web/ ||
  fail "upload stopped partway. The live site may be broken: run this again."
