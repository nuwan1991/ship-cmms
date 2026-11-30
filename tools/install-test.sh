#!/usr/bin/env bash
# CMMS test installation with demo data (Linux / macOS). Same steps as tools/install-test.ps1.
# Creates a SEPARATE test hub in ./data-test; the real ./data folder is not touched.
#   tools/install-test.sh [--reset] [--skip-build] [--no-start]
#   Environment: CMMS_PORT (default 8080), TEST_PASSWORD (default Demo#Ship2026)
set -euo pipefail
cd "$(dirname "$0")/.."
RESET=0; SKIP_BUILD=0; NO_START=0
for a in "$@"; do case "$a" in --reset) RESET=1;; --skip-build) SKIP_BUILD=1;; --no-start) NO_START=1;; *) echo "Unknown option $a"; exit 2;; esac; done
PASSWORD="${TEST_PASSWORD:-Demo#Ship2026}"
export CMMS_DATA_DIR="$PWD/data-test" CMMS_PORT="${CMMS_PORT:-8080}"
step() { printf '\n==> %s\n' "$1"; }

step 'Checking Node.js'
node -e 'const [a,b,c]=process.versions.node.split(".").map(Number); if(a!==22||b<23||(b===23&&c<4)){console.error(`Node ${process.versions.node}: need 22.23.4 or a later 22.x`);process.exit(1)}'
node -v

if [ "$SKIP_BUILD" = 0 ]; then
  step 'Downloading and building'
  npm ci
  npm run web:install
  npm run web:build
  npm run build:server
fi

step "Machine check (test data folder $CMMS_DATA_DIR)"
npm run -s ops -- check

if [ -f "$CMMS_DATA_DIR/cmms.sqlite" ] && [ "$RESET" = 0 ]; then
  echo 'Test data already exists; keeping it (use --reset to start over).'
else
  rm -rf "$CMMS_DATA_DIR"
  step 'Creating the test hub and administrator'
  npm run -s ops -- setup --kind hub --code TEST --name "Test Fleet HQ" --admin admin --password "$PASSWORD"
  step 'Loading demo data'
  npm run -s seed:demo-org
  npm run -s asset-tags -- setup
  npm run -s label-numbers -- setup
  npm run -s work-numbers -- setup
  npm run -s store-numbers -- setup
  npm run -s seed:demo-assets
  npm run -s seed:demo-survey
  npm run -s seed:demo-work
  npm run -s seed:demo-pm
  npm run -s seed:demo-stores
  step 'Data checks and first backup'
  npm run -s ops -- integrity
  npm run -s ops -- backup
fi

printf '\nTEST INSTALLATION READY\n  http://localhost:%s   user: admin   password: %s\n  Start again: CMMS_DATA_DIR=data-test npm start\n' "$CMMS_PORT" "$PASSWORD"
[ "$NO_START" = 1 ] || exec node dist/main.js
