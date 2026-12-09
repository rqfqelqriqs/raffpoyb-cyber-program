#!/bin/bash
# BREAKPOINT — double-click to launch the local app (macOS).
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install the LTS from https://nodejs.org then double-click this again."
  read -p "Press enter to close…"; exit 1
fi
echo "Starting BREAKPOINT… your browser will open at http://localhost:4173"
node server.mjs
