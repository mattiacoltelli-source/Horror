#!/usr/bin/env bash
# Esegue solo i test affidabili: tools/tests-trusted.txt. Uso: bash tools/run_tests.sh [vm|browser|tutti]
cd "$(dirname "$0")/.." || exit 1
mode=${1:-vm}; fail=0
export NODE_PATH=${NODE_PATH:-$(npm root -g)} CHROMIUM_PATH=${CHROMIUM_PATH:-/opt/pw-browsers/chromium}
while read -r kind file; do
  [[ -z $kind || $kind == \#* ]] && continue
  [[ $mode != tutti && $mode != $kind ]] && continue
  if timeout 400 node --experimental-vm-modules --no-warnings "tools/$file" >/dev/null 2>&1; then echo "ok   $file"; else echo "FAIL $file"; fail=1; fi
done < tools/tests-trusted.txt
exit $fail
