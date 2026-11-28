#!/bin/sh
# Every outside host the server code names must be listed in docs/data-sources.md, so the data-source register can't
# silently fall behind the code. Run from backend/ (CI does). Exits 1 and lists the missing hosts.
set -e
cd "$(dirname "$0")/.."
DOC=../docs/data-sources.md
[ -f "$DOC" ] || { echo "hosts-check: $DOC not found"; exit 1; }
missing=0
for h in $(grep -ohE 'https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}' src/main/java/com/quantera/*.java | sed 's#https://##' | sort -u); do
  if ! grep -qF "$h" "$DOC"; then echo "hosts-check: $h is used in backend/src/main but not named in docs/data-sources.md"; missing=1; fi
done
[ "$missing" -eq 0 ] && echo "hosts-check: every outside host in the server code is in docs/data-sources.md"
exit $missing
