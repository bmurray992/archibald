#!/bin/bash
# Fix script for run_archie.py

cd /home/archie/archie

cat > run_archie_fixed.py << 'SCRIPT_END'
#!/usr/bin/env python3
import sys
import os
from pathlib import Path

# Add the current directory to Python path
sys.path.insert(0, str(Path(__file__).parent))

# Set default environment variables if not present
os.environ.setdefault('ARCHIE_API_PORT', '8090')
os.environ.setdefault('ARCHIE_DATABASE_PATH', 'database/memory.db')

# Import uvicorn and app at top level
import uvicorn
from api.main import app

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get('ARCHIE_API_PORT', 8090)))
SCRIPT_END

# Fix ownership and permissions
sudo chown archie:archie run_archie_fixed.py
sudo chmod +x run_archie_fixed.py

# Backup old and replace
sudo -u archie mv run_archie.py run_archie_old.py
sudo -u archie mv run_archie_fixed.py run_archie.py

echo "Fixed run_archie.py - now restart the service:"
echo "sudo systemctl restart archie"