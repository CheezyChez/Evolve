#!/bin/bash
# Starts a small local web server for this copy of Evolve and opens it in your browser.
cd "$(dirname "$0")"
PORT=8137
if ! lsof -i :$PORT >/dev/null 2>&1; then
  python3 -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1 &
  sleep 1
fi
open "http://127.0.0.1:$PORT/index.html"
echo "Evolve Challenges is running at http://127.0.0.1:$PORT  (close this window to stop it)"
wait
