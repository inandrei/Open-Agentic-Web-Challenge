#!/bin/sh
# Serves the five local sites, each on its own port (its own origin). Ctrl+C stops them.
cd "$(dirname "$0")"; trap 'kill 0' INT TERM
p=8100; for s in host venue catering dj cleaning; do node vendor/agentify/scripts/serve_site.mjs dist/local/$s --port $p & p=$((p+1)); done; wait
