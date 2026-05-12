#!/bin/bash
# Archie update script — run on the Pi AFTER `git pull` (or rsync).
#
# Refreshes Python deps, rebuilds the React UI, and restarts the service.
# Idempotent and safe to run even when nothing changed (pip/npm will no-op
# on unchanged manifests; the UI rebuild always reruns because Vite is fast
# enough on a Pi and it avoids "is the bundle stale?" surprises).
#
# Usage:
#   sudo ./deployment/update.sh

set -e

CURRENT_USER="${SUDO_USER:-$(whoami)}"
ARCHIE_HOME="/home/$CURRENT_USER/archibald/archie"

if [ "$EUID" -ne 0 ]; then
    echo "❌ Must run as root (for systemctl). Try: sudo $0"
    exit 1
fi

if [ ! -f "$ARCHIE_HOME/run_archie.py" ]; then
    echo "❌ run_archie.py not found in $ARCHIE_HOME"
    echo "   Pulled into a different directory? Adjust ARCHIE_HOME and retry."
    exit 1
fi

echo "🔄 Updating Archie at $ARCHIE_HOME (as $CURRENT_USER)"

# --- Python deps ------------------------------------------------------------
if [ -d "$ARCHIE_HOME/.venv" ]; then
    echo "🐍 Syncing Python dependencies..."
    sudo -u "$CURRENT_USER" "$ARCHIE_HOME/.venv/bin/pip" install \
        -r "$ARCHIE_HOME/requirements.txt"
else
    echo "❌ .venv missing — run deployment/install_local.sh first."
    exit 1
fi

# --- React UI ---------------------------------------------------------------
if [ -d "$ARCHIE_HOME/archivist-ui" ]; then
    echo "⚛️  Rebuilding React UI..."
    cd "$ARCHIE_HOME/archivist-ui"
    # Wipe any prior dist/ (may be root-owned from an earlier sudo run, which
    # would otherwise break Vite's emptyDir step with EACCES on rebuild).
    rm -rf dist
    sudo -u "$CURRENT_USER" npm install
    sudo -u "$CURRENT_USER" npm run build
    cd "$ARCHIE_HOME"
else
    echo "ℹ️  No archivist-ui/ directory — skipping UI build."
fi

# --- Systemd unit refresh ---------------------------------------------------
# Cheap; covers the case where a pull updated /etc/systemd/system/archie.service
# (it won't unless install_local.sh was re-run, but daemon-reload is harmless).
systemctl daemon-reload

# --- Restart ----------------------------------------------------------------
echo "🔧 Restarting archie.service..."
systemctl restart archie

# --- Verify -----------------------------------------------------------------
sleep 2
echo ""
echo "🔍 Service status:"
systemctl status archie --no-pager -l | head -n 15 || true
echo ""
echo "🩺 Health check:"
if curl -fsS --max-time 5 http://localhost:8090/health; then
    echo ""
    echo "✅ Archie is running."
else
    echo "⚠️  No response on :8090. Recent logs:"
    journalctl -u archie -n 30 --no-pager
    exit 1
fi
