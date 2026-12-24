#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
fi
args=()
port=4174
if [[ "$1" == --demo ]]; then
  args=(--demo)
  port=4173
fi
url="http://127.0.0.1:$port"
if ! curl -fsS "$url/" 2>/dev/null | grep -q 'JobTracker · Applications'; then
  if [[ ! -d node_modules/docx || ! -d node_modules/diff || ! -d node_modules/@veriworkly/ats-engine ]]; then npm ci; fi
  npm run build
  node server.mjs "${args[@]}" &
  pid=$!
  trap 'kill $pid 2>/dev/null || true' EXIT
  for attempt in {1..50}; do
    if curl -fsS "$url/" 2>/dev/null | grep -q 'JobTracker · Applications'; then break; fi
    sleep .2
  done
  kill -0 $pid
fi
open "$url"
if [[ -n "$pid" ]]; then wait $pid; fi
