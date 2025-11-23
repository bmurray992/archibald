"""
Percy helper: compose, sign, and send a memory batch to Archie

Usage:
  python scripts/percy_send_batch.py --token <DEVICE_TOKEN> --key percival_key.pem

This example sends a small plaintext batch and signs the canonical JSON with Percy's RSA private key.

Note: This script does not perform payload encryption. For sensitive data use an encryption layer
as described in the design doc.
"""
import argparse
import json
import base64
import time
import uuid
from pathlib import Path
from typing import List, Dict, Any

import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.backends import default_backend


def load_private_key(path: str):
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Private key not found: {path}")
    with open(p, 'rb') as f:
        return serialization.load_pem_private_key(f.read(), password=None, backend=default_backend())


def canonical_json(obj: Dict[str, Any]) -> bytes:
    """Return a canonical JSON representation for signing."""
    return json.dumps(obj, sort_keys=True, separators=(',', ':')).encode('utf-8')


def sign_batch(private_key, batch_obj: Dict[str, Any]) -> str:
    payload = {k: batch_obj[k] for k in batch_obj.keys() if k != 'signature'}
    data = canonical_json(payload)
    sig = private_key.sign(
        data,
        padding.PSS(
            mgf=padding.MGF1(hashes.SHA256()),
            salt_length=padding.PSS.MAX_LENGTH
        ),
        hashes.SHA256()
    )
    return base64.b64encode(sig).decode('utf-8')


def send_batch(url: str, token: str, batch: Dict[str, Any]):
    headers = {
        'Authorization': f"Bearer {token}",
        'Content-Type': 'application/json'
    }
    resp = requests.post(url, headers=headers, json=batch, timeout=30)
    resp.raise_for_status()
    return resp.json()


def make_sample_entry(i: int) -> Dict[str, Any]:
    now = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    eid = f"note_percy_{int(time.time())}_{i}"
    return {
        'type': 'note',
        'entity': {
            'id': eid,
            'title': f"Percy note {i}",
            'snippet': f"Automated note {i} from Percy",
            'tags': ['percival','automation'],
            'backlinks_count': 0,
            'source_paths': [],
            'word_count': 10,
            'language': 'en',
            'created': now,
            'updated': now
        },
        'tags': ['automation'],
        'sensitive': False,
        'metadata': {'zone': 1}
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--token', required=True, help='Device token (Bearer) for Archie')
    p.add_argument('--key', required=True, help='Path to Percy private key PEM file')
    p.add_argument('--url', default='http://localhost:8090/api/memory/sync/from_percy', help='Archie endpoint')
    p.add_argument('--count', type=int, default=3, help='Number of sample entries to send')

    args = p.parse_args()

    priv = load_private_key(args.key)

    batch = {
        'batch_id': str(uuid.uuid4()),
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'entries': [make_sample_entry(i) for i in range(args.count)]
    }

    sig = sign_batch(priv, batch)
    batch['signature'] = sig

    print('Sending batch:', batch['batch_id'])
    resp = send_batch(args.url, args.token, batch)
    print('Response:', json.dumps(resp, indent=2))


if __name__ == '__main__':
    main()
