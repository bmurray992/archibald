#!/bin/bash
# Quick deploy script - transfer Archie to Raspberry Pi via rsync
# Usage: ./deploy_to_pi.sh [PI_IP] [PI_USER]

PI_IP="${1:-10.0.0.113}"
PI_USER="${2:-bwm9492}"
ARCHIE_DIR="/home/$PI_USER/archibald/archie"

# Get the absolute path to the archie directory (parent of deployment/)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ARCHIE_SOURCE="$(dirname "$SCRIPT_DIR")"

echo "🚀 Deploying Archie to Raspberry Pi at $PI_USER@$PI_IP"
echo "📂 Source: $ARCHIE_SOURCE"
echo ""

# Create directory on Pi first
echo "📁 Creating directory on Pi..."
ssh "$PI_USER@$PI_IP" "mkdir -p $ARCHIE_DIR"

# Sync files (excluding large/unnecessary files)
echo "📦 Transferring files..."
rsync -avz --progress \
    --exclude '.venv' \
    --exclude '__pycache__' \
    --exclude '*.pyc' \
    --exclude '.git' \
    --exclude 'storage/db/*.sqlite3' \
    --exclude 'logs/*' \
    --exclude '.env' \
    --exclude 'node_modules' \
    --exclude 'archivist-ui/dist' \
    "$ARCHIE_SOURCE/" \
    "$PI_USER@$PI_IP:$ARCHIE_DIR/"

echo ""
echo "✅ Files transferred!"
echo ""
echo "📋 Now SSH into the Pi and run the setup:"
echo ""
echo "   ssh $PI_USER@$PI_IP"
echo "   cd $ARCHIE_DIR/deployment"
echo "   sudo ./install_local.sh"
echo ""
echo "   Or to just rebuild the React UI without full reinstall:"
echo "   cd $ARCHIE_DIR/archivist-ui && npm install && npm run build"
echo "   sudo systemctl restart archie"
echo ""
echo "📡 The UI will be available at: http://$PI_IP:8090/archivist"
echo ""
