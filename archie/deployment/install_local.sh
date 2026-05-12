#!/bin/bash
# Archie Installation Script for Raspberry Pi (Local files already transferred)
# Run this AFTER transferring files with rsync/scp

set -e

echo "🧠 Installing Archie on Raspberry Pi (from local files)..."

# Get the current user who transferred the files
CURRENT_USER="${SUDO_USER:-$(whoami)}"
ARCHIE_HOME="/home/$CURRENT_USER/archibald/archie"

echo "📁 Installing from: $ARCHIE_HOME"
echo "👤 User: $CURRENT_USER"

# Check if we're in the right directory
if [ ! -f "$ARCHIE_HOME/run_archie.py" ]; then
    echo "❌ Error: run_archie.py not found in $ARCHIE_HOME"
    echo "   Make sure you transferred files correctly and are running from the right location"
    exit 1
fi

# Update system
echo "📦 Updating system packages..."
apt update && apt upgrade -y

# Install Python and dependencies
echo "🐍 Installing Python, system dependencies..."
apt install -y python3 python3-pip python3-venv git sqlite3 nginx \
    tesseract-ocr tesseract-ocr-eng python3-magic \
    libmagic1 poppler-utils imagemagick

# Install Node.js for React UI build
echo "📦 Installing Node.js..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt install -y nodejs
fi
echo "   Node.js version: $(node --version)"
echo "   npm version: $(npm --version)"

# Install ExFAT support (exfatprogs for Bookworm+, fallback for older)
echo "💾 Installing ExFAT support..."
apt install -y exfatprogs 2>/dev/null || apt install -y exfat-fuse exfat-utils

# Set up Python environment
echo "🔧 Setting up Python virtual environment..."
cd "$ARCHIE_HOME"
sudo -u "$CURRENT_USER" python3 -m venv .venv
sudo -u "$CURRENT_USER" .venv/bin/pip install --upgrade pip
sudo -u "$CURRENT_USER" .venv/bin/pip install -r requirements.txt

# Build React UI
echo "⚛️  Building React UI..."
if [ -d "$ARCHIE_HOME/archivist-ui" ]; then
    cd "$ARCHIE_HOME/archivist-ui"
    # Wipe any prior dist/ (may be root-owned from an earlier sudo run, which
    # would otherwise break Vite's emptyDir step with EACCES on rebuild).
    rm -rf dist
    sudo -u "$CURRENT_USER" npm install
    sudo -u "$CURRENT_USER" npm run build
    cd "$ARCHIE_HOME"
    echo "   React UI built successfully"
else
    echo "   Warning: archivist-ui directory not found, skipping UI build"
fi

# Create configuration
echo "⚙️ Setting up configuration..."
if [ ! -f "$ARCHIE_HOME/.env" ]; then
    SECRET_KEY=$(openssl rand -base64 32)
    sudo -u "$CURRENT_USER" tee "$ARCHIE_HOME/.env" > /dev/null <<EOF
# ArchieOS Configuration
ARCHIE_API_PORT=8090
ARCHIE_DATABASE_PATH=database/memory.db
ARCHIE_PERSONALITY_MODE=content
ARCHIE_AUTO_ARCHIVE_DAYS=90
ARCHIE_LOG_LEVEL=INFO
ARCHIE_SECRET_KEY=$SECRET_KEY
ARCHIE_CORS_ORIGINS=*
ARCHIE_DATA_ROOT=/mnt/archie/storage
ARCHIE_EXTERNAL_DRIVE_ENABLED=true
ARCHIE_EXTERNAL_DRIVE_PATH=/mnt/archie
EOF
    echo "📝 Configuration created with generated secret key."
fi

# Create directories
sudo -u "$CURRENT_USER" mkdir -p "$ARCHIE_HOME/logs"
sudo -u "$CURRENT_USER" mkdir -p "$ARCHIE_HOME/backups"
sudo -u "$CURRENT_USER" mkdir -p "$ARCHIE_HOME/database"

# Set up external drive detection and mounting
echo "💾 Setting up ExFAT drive detection..."
tee /usr/local/bin/archie-mount-drive.sh > /dev/null <<'EOF'
#!/bin/bash
# Auto-mount script for Archie ExFAT drive

MOUNT_POINT="/mnt/archie"
LOG_FILE="/var/log/archie-mount.log"

log_message() {
    # Append to the log if we can; otherwise fall back to stdout so a manual
    # run by an unprivileged user (or any caller without write access to
    # /var/log) doesn't fail the script with a redirect error.
    if ! echo "$(date '+%Y-%m-%d %H:%M:%S') $1" >> "$LOG_FILE" 2>/dev/null; then
        echo "$(date '+%Y-%m-%d %H:%M:%S') $1"
    fi
}

# Create mount point if it doesn't exist
if [ ! -d "$MOUNT_POINT" ]; then
    mkdir -p "$MOUNT_POINT"
fi

# Look for drive labeled "Archie"
ARCHIE_DEVICE=$(lsblk -rno NAME,LABEL | awk '$2=="Archie" {print "/dev/"$1}' | head -1)

if [ -n "$ARCHIE_DEVICE" ] && [ -e "$ARCHIE_DEVICE" ]; then
    # Check if already mounted
    if ! mountpoint -q "$MOUNT_POINT"; then
        log_message "Mounting Archie drive: $ARCHIE_DEVICE"
        if mount "$ARCHIE_DEVICE" "$MOUNT_POINT"; then
            log_message "Successfully mounted Archie drive"
            # Get the user from archie home path
            ARCHIE_USER=$(stat -c '%U' /home/*/archibald 2>/dev/null | head -1)
            if [ -n "$ARCHIE_USER" ]; then
                chown "$ARCHIE_USER:$ARCHIE_USER" "$MOUNT_POINT"
            fi
        else
            log_message "Failed to mount Archie drive"
        fi
    else
        log_message "Archie drive already mounted"
    fi
else
    log_message "Archie drive not found"
fi
EOF

chmod +x /usr/local/bin/archie-mount-drive.sh

# Set up systemd service
echo "🔧 Setting up systemd service..."
tee /etc/systemd/system/archie.service > /dev/null <<EOF
[Unit]
Description=Archie Memory Archivist
After=network.target multi-user.target
Wants=archie-mount.service

[Service]
Type=simple
User=$CURRENT_USER
WorkingDirectory=$ARCHIE_HOME
Environment="PATH=$ARCHIE_HOME/.venv/bin:/usr/local/bin:/usr/bin:/bin"
Environment="PYTHONPATH=$ARCHIE_HOME"
# Load .env into the process environment. The codebase reads via os.getenv()
# but does not call load_dotenv(), so the .env file is only effective if
# systemd injects it. Leading "-" makes the file optional (no failure if
# missing). Values with literal "\$" (e.g. bcrypt hashes) work here because
# systemd does NOT perform variable expansion on EnvironmentFile contents.
EnvironmentFile=-$ARCHIE_HOME/.env
# The "+" prefix runs ExecStartPre as root regardless of User= above, which
# is required because the mount script needs root to mount(8) and to append
# to its root-owned /var/log/archie-mount.log. Without "+" the pre-start
# inherits User=$CURRENT_USER and fails with EACCES on the log redirect.
ExecStartPre=+/usr/local/bin/archie-mount-drive.sh
ExecStart=$ARCHIE_HOME/.venv/bin/python run_archie.py
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

# Set up drive mounting service
tee /etc/systemd/system/archie-mount.service > /dev/null <<EOF
[Unit]
Description=Mount Archie ExFAT Drive
DefaultDependencies=false
After=systemd-udev-settle.service
Before=local-fs.target
Wants=systemd-udev-settle.service

[Service]
Type=oneshot
ExecStart=/usr/local/bin/archie-mount-drive.sh
RemainAfterExit=true

[Install]
WantedBy=local-fs.target
EOF

# Set up drive monitor service
tee /etc/systemd/system/archie-drive-monitor.service > /dev/null <<EOF
[Unit]
Description=ArchieOS External Drive Monitor
After=multi-user.target

[Service]
Type=simple
ExecStart=/usr/bin/bash -c 'while true; do if ! mountpoint -q /mnt/archie; then /usr/local/bin/archie-mount-drive.sh; fi; sleep 30; done'
Restart=always
User=root

[Install]
WantedBy=multi-user.target
EOF

# Enable and start services
systemctl daemon-reload
systemctl enable archie-mount.service
systemctl enable archie.service
systemctl enable archie-drive-monitor.service

# Try to mount drive now
echo "💾 Attempting to mount Archie drive..."
/usr/local/bin/archie-mount-drive.sh || true

# Start services. Each is best-effort here so a transient start failure
# (e.g. drive not yet plugged in, port temporarily held by an old process)
# doesn't abort the rest of the installer — the final status block below
# surfaces the real state for the user.
systemctl start archie-mount.service || true
systemctl start archie-drive-monitor.service || true
systemctl start archie.service || true

# Set up nginx reverse proxy
echo "🌐 Setting up nginx reverse proxy..."
tee /etc/nginx/sites-available/archie > /dev/null <<'NGINX'
server {
    listen 80;
    server_name archie.local _;

    # Increase client max body size for file uploads
    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:8090;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket support
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
NGINX

ln -sf /etc/nginx/sites-available/archie /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# Set up log rotation
echo "📝 Setting up log rotation..."
tee /etc/logrotate.d/archie > /dev/null <<EOF
$ARCHIE_HOME/logs/*.log {
    daily
    missingok
    rotate 52
    compress
    delaycompress
    notifempty
    create 644 $CURRENT_USER $CURRENT_USER
}

/var/log/archie-mount.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 root root
}
EOF

# Create udev rule for automatic drive mounting
echo "🔌 Setting up udev rule for automatic drive detection..."
tee /etc/udev/rules.d/99-archie-drive.rules > /dev/null <<EOF
# Automatically mount Archie ExFAT drive
SUBSYSTEM=="block", ENV{ID_FS_LABEL}=="Archie", ENV{ID_FS_TYPE}=="exfat", ACTION=="add", RUN+="/usr/local/bin/archie-mount-drive.sh"
EOF

# Reload udev rules
udevadm control --reload-rules

# Final status
echo ""
echo "✅ Archie installation completed!"
echo ""
echo "🔍 Status check:"
systemctl status archie --no-pager -l || true
echo ""
echo "💾 Drive status:"
if mountpoint -q /mnt/archie; then
    echo "   ✅ Archie drive mounted at /mnt/archie"
    df -h /mnt/archie
else
    echo "   ⚠️  Archie drive not mounted. Connect your ExFAT drive labeled 'Archie'"
fi
echo ""
PI_IP=$(hostname -I | awk '{print $1}')
echo "📡 Archie should be available at:"
echo "   - http://$PI_IP:8090"
echo "   - http://archie.local (if mDNS is working)"
echo ""
echo "📋 Useful commands:"
echo "   sudo systemctl status archie              # Check status"
echo "   sudo journalctl -u archie -f              # View logs"
echo "   sudo systemctl restart archie             # Restart service"
echo "   /usr/local/bin/archie-mount-drive.sh      # Manual drive mount"
echo ""
echo "🎉 Archie is ready to serve as your memory archivist!"
