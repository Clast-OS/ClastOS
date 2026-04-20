#!/usr/bin/env bash
# Build the ClastOS Python backend into a self-contained binary using PyInstaller.
# Output: dist-python/ClastOS-backend (macOS) or dist-python/ClastOS-backend.exe (Windows)
#
# Usage: ./scripts/build-backend.sh
# Run from the repo root.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"
OUT_DIR="$REPO_ROOT/dist-python"

cd "$BACKEND_DIR"

# Ensure PyInstaller is available
pip install pyinstaller --quiet

# Clean previous build
rm -rf build dist __pycache__ ClastOS-backend.spec 2>/dev/null || true

pyinstaller \
  --onedir \
  --name ClastOS-backend \
  --distpath "$OUT_DIR" \
  --workpath "$BACKEND_DIR/build" \
  --specpath "$BACKEND_DIR" \
  --hidden-import uvicorn.logging \
  --hidden-import uvicorn.loops \
  --hidden-import uvicorn.loops.auto \
  --hidden-import uvicorn.protocols \
  --hidden-import uvicorn.protocols.http \
  --hidden-import uvicorn.protocols.http.auto \
  --hidden-import uvicorn.protocols.websockets.auto \
  --hidden-import uvicorn.lifespan \
  --hidden-import uvicorn.lifespan.on \
  --hidden-import duckdb \
  --hidden-import langgraph \
  --hidden-import langchain_core \
  --collect-data duckdb \
  --collect-data langgraph \
  --add-data "database/data:database/data" \
  main_packaged.py

echo ""
echo "✓ Backend binary written to: $OUT_DIR/ClastOS-backend/"
echo "  Executable: $OUT_DIR/ClastOS-backend/ClastOS-backend"
