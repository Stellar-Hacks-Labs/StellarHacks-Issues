#!/usr/bin/env bash
# Runs the rebuild drill end to end against a local scratch Postgres, with the
# synthetic sample log. Proves the machinery (rebuild, compare, guard rails,
# exit codes), not a restore: nothing here is a Supabase project or real data.
#
#   PGADMIN_URL=postgres://user:pass@127.0.0.1:5432/postgres drill/local-drill.sh
#
# PGADMIN_URL must be a server you may create and drop databases on. Databases
# are named drill_<pid>_* and dropped on exit.
set -euo pipefail

cd "$(dirname "$0")/.."
: "${PGADMIN_URL:?set PGADMIN_URL to a local postgres you may create databases on}"

base="${PGADMIN_URL%/*}"
tag="drill_$$"
dbs=()

cleanup() {
  for db in "${dbs[@]}"; do psql -X -q "$PGADMIN_URL" -c "drop database if exists \"$db\"" >/dev/null; done
}
trap cleanup EXIT

fresh() {
  dbs+=("${tag}_$1")
  psql -X -q "$PGADMIN_URL" -c "create database \"${tag}_$1\"" >/dev/null
  psql -X -q -v ON_ERROR_STOP=1 "$base/${tag}_$1" -f drill/scratch-schema.sql >/dev/null
}

drill() { # <target db> <reference db> [args]
  local target="$1" reference="$2"; shift 2
  DRILL_TARGET_DB_URL="$base/${tag}_$target" DRILL_REFERENCE_DB_URL="$base/${tag}_$reference" \
    npx tsx src/drill/main.ts --events-file test/data/drill-log.json "$@"
}

fresh seed; fresh reference; fresh empty1; fresh empty2; fresh empty3; fresh busy

echo "== 1. seed a reference: rebuild once, then copy the rows into the reference =="
drill seed reference >/dev/null || true # differs from the still empty reference, by design
pg_dump -a --no-owner "$base/${tag}_seed" | psql -X -q -v ON_ERROR_STOP=1 "$base/${tag}_reference" >/dev/null

echo; echo "== 2. rebuild into an empty database and compare: expect all tables match, exit 0 =="
drill empty1 reference; echo "exit status: $?"

echo; echo "== 3. tamper with the reference, rebuild again: expect a diff, exit 1 =="
psql -X -q "$base/${tag}_reference" -c "update results set final_score = final_score + 1; delete from participants where address like 'GD5U%'; update payments set amount = amount + 1 where rank = 1 and recipient like 'GA3A%';"
set +e; drill empty2 reference; echo "exit status: $?"; set -e

echo; echo "== 4. refuse a target that is not empty, exit 2 =="
set +e; drill empty1 reference; echo "exit status: $?"; set -e

echo; echo "== 5. refuse the reference as the target, exit 2 =="
set +e; drill reference reference; echo "exit status: $?"; set -e
