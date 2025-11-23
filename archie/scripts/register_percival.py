"""
Register Percy (Percival) with Archie and print the device token.

Usage:
  python scripts/register_percival.py --pubkey percival_pub.pem --name percival_service --scopes memory.write,memory.sync

This calls /api/auth/register_device and prints the returned token JSON.
"""
import argparse
import json
from pathlib import Path
import requests


def read_pubkey(path: str) -> str:
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Public key file not found: {path}")
    return p.read_text()


def register(url: str, name: str, pubkey: str, scopes: list):
    payload = {
        'device_name': name,
        'public_key': pubkey,
        'scopes': scopes,
        'device_type': 'percival_agent',
        'os_version': 'percival-1.0',
        'app_version': '1.0'
    }

    resp = requests.post(url, json=payload, timeout=30)
    resp.raise_for_status()
    return resp.json()


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--pubkey', required=True)
    p.add_argument('--name', default='percival_service')
    p.add_argument('--scopes', default='memory.write,memory.sync')
    p.add_argument('--url', default='http://localhost:8090/api/auth/register_device')

    args = p.parse_args()
    pub = read_pubkey(args.pubkey)
    scopes = [s.strip() for s in args.scopes.split(',') if s.strip()]

    result = register(args.url, args.name, pub, scopes)
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
