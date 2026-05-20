#!/bin/bash
# ═══════════════════════════════════════════════════════════════
# SalesIQ v2.0 — Start All Services
# Run from the project root.
# ═══════════════════════════════════════════════════════════════

set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "╔══════════════════════════════════════════════╗"
echo "║      SalesIQ v2.0 — Starting Services        ║"
echo "╚══════════════════════════════════════════════╝"

# ── Colors ────────────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() { echo -e "${GREEN}[SalesIQ]${NC} $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
info() { echo -e "${BLUE}[INFO]${NC} $1"; }

# ── Check .env files ──────────────────────────────────────────
check_env() {
  local dir=$1
  local name=$2
  if [ ! -f "$dir/.env" ]; then
    if [ -f "$dir/.env.example" ]; then
      warn "$name: .env not found. Copying from .env.example..."
      cp "$dir/.env.example" "$dir/.env"
      warn "⚠️  Edit $dir/.env and add your API keys before running!"
    fi
  fi
}

check_env "$SCRIPT_DIR/fastapi-ai" "FastAPI"
check_env "$SCRIPT_DIR/nestjs-backend" "NestJS"
check_env "$SCRIPT_DIR/../salesiq-enhanced" "Frontend"

# ── Start FastAPI ─────────────────────────────────────────────
log "Starting FastAPI AI Engine (port 8000)..."
if [ -d "$SCRIPT_DIR/fastapi-ai" ]; then
  cd "$SCRIPT_DIR/fastapi-ai"

  # Install deps if needed
  if [ ! -d "venv" ]; then
    info "Creating Python virtual environment..."
    python3 -m venv venv
  fi

  source venv/bin/activate
  pip install -q -r requirements.txt

  # Start FastAPI in background
  uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
  FASTAPI_PID=$!
  log "FastAPI started (PID: $FASTAPI_PID)"
  cd "$SCRIPT_DIR"
else
  warn "fastapi-ai directory not found. Skipping FastAPI."
fi

# ── Wait for FastAPI ──────────────────────────────────────────
info "Waiting for FastAPI to be ready..."
for i in {1..15}; do
  if curl -s http://localhost:8000/health > /dev/null 2>&1; then
    log "✅ FastAPI is ready at http://localhost:8000"
    break
  fi
  sleep 1
done

# ── Start NestJS ──────────────────────────────────────────────
log "Starting NestJS Backend (port 3001)..."
if [ -d "$SCRIPT_DIR/nestjs-backend" ]; then
  cd "$SCRIPT_DIR/nestjs-backend"
  npm install -q
  npm run start:dev &
  NESTJS_PID=$!
  log "NestJS started (PID: $NESTJS_PID)"
  cd "$SCRIPT_DIR"
else
  warn "nestjs-backend directory not found. Skipping NestJS."
fi

# ── Start Frontend ────────────────────────────────────────────
log "Starting Frontend (Vite, port 5173)..."
FRONTEND_DIR="$SCRIPT_DIR/../salesiq-enhanced"
if [ -d "$FRONTEND_DIR" ]; then
  cd "$FRONTEND_DIR"
  npm install -q
  npm run dev &
  FRONTEND_PID=$!
  log "Frontend started (PID: $FRONTEND_PID)"
  cd "$SCRIPT_DIR"
else
  warn "salesiq-enhanced directory not found. Skipping frontend."
fi

# ── Summary ───────────────────────────────────────────────────
echo ""
echo "╔══════════════════════════════════════════════╗"
echo "║         All Services Running! 🚀             ║"
echo "╠══════════════════════════════════════════════╣"
echo "║  Frontend:  http://localhost:5173            ║"
echo "║  NestJS:    http://localhost:3001/api/v1     ║"
echo "║  FastAPI:   http://localhost:8000            ║"
echo "║  API Docs:  http://localhost:8000/docs       ║"
echo "╚══════════════════════════════════════════════╝"
echo ""
info "Press Ctrl+C to stop all services."

# ── Wait & Cleanup ────────────────────────────────────────────
cleanup() {
  echo ""
  log "Shutting down services..."
  kill $FASTAPI_PID 2>/dev/null || true
  kill $NESTJS_PID 2>/dev/null || true
  kill $FRONTEND_PID 2>/dev/null || true
  log "All services stopped."
}
trap cleanup EXIT INT TERM

wait
