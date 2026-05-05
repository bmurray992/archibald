#!/usr/bin/env python3
"""
Download MaxMind GeoLite2 Database
Run this script to download the GeoLite2-City database for IP geolocation
"""
import sys
import urllib.request
import tarfile
import shutil
from pathlib import Path

GEOIP_DIR = Path(__file__).parent.parent / "archie_core" / "geoip"
DB_FILE = GEOIP_DIR / "GeoLite2-City.mmdb"

# Direct download URL for GeoLite2-City (no account required for older versions)
# Note: MaxMind requires an account for the latest versions
# This uses a mirror or you can download manually from maxmind.com
FALLBACK_URL = "https://github.com/P3TERX/GeoLite.mmdb/raw/download/GeoLite2-City.mmdb"


def check_existing():
    """Check if database already exists"""
    if DB_FILE.exists():
        size_mb = DB_FILE.stat().st_size / (1024 * 1024)
        print(f"✓ GeoIP database already exists: {DB_FILE}")
        print(f"  Size: {size_mb:.1f} MB")
        print(f"\nTo update, delete the file and run this script again.")
        return True
    return False


def download_direct():
    """Download database directly from mirror"""
    print("\n📥 Downloading GeoLite2-City database...")
    print(f"   Source: {FALLBACK_URL}")

    try:
        # Ensure directory exists
        GEOIP_DIR.mkdir(parents=True, exist_ok=True)

        # Download to temporary file
        temp_file = GEOIP_DIR / "GeoLite2-City.mmdb.tmp"

        def progress(count, block_size, total_size):
            if total_size > 0:
                percent = count * block_size * 100 / total_size
                mb_downloaded = count * block_size / (1024 * 1024)
                total_mb = total_size / (1024 * 1024)
                print(f"\r   Progress: {percent:.1f}% ({mb_downloaded:.1f}/{total_mb:.1f} MB)", end="")

        urllib.request.urlretrieve(FALLBACK_URL, temp_file, reporthook=progress)
        print()  # New line after progress

        # Move to final location
        shutil.move(temp_file, DB_FILE)

        size_mb = DB_FILE.stat().st_size / (1024 * 1024)
        print(f"✅ Download complete!")
        print(f"   Database saved to: {DB_FILE}")
        print(f"   Size: {size_mb:.1f} MB")
        return True

    except Exception as e:
        print(f"\n❌ Download failed: {e}")
        if temp_file.exists():
            temp_file.unlink()
        return False


def download_with_license_key():
    """Download database using MaxMind license key"""
    print("\n🔑 MaxMind License Key Method")
    print("=" * 60)
    print("To get a license key:")
    print("1. Sign up for a free account at https://www.maxmind.com/en/geolite2/signup")
    print("2. Go to https://www.maxmind.com/en/accounts/current/license-key")
    print("3. Generate a new license key")
    print()

    license_key = input("Enter your MaxMind license key (or press Enter to skip): ").strip()

    if not license_key:
        print("Skipping MaxMind download.")
        return False

    download_url = (
        f"https://download.maxmind.com/app/geoip_download"
        f"?edition_id=GeoLite2-City&license_key={license_key}&suffix=tar.gz"
    )

    print(f"\n📥 Downloading from MaxMind...")

    try:
        # Ensure directory exists
        GEOIP_DIR.mkdir(parents=True, exist_ok=True)

        # Download tarball
        temp_tar = GEOIP_DIR / "GeoLite2-City.tar.gz"

        def progress(count, block_size, total_size):
            if total_size > 0:
                percent = count * block_size * 100 / total_size
                print(f"\r   Progress: {percent:.1f}%", end="")

        urllib.request.urlretrieve(download_url, temp_tar, reporthook=progress)
        print()

        # Extract the .mmdb file from tarball
        print("   Extracting database...")
        with tarfile.open(temp_tar, "r:gz") as tar:
            # Find the .mmdb file in the tarball
            for member in tar.getmembers():
                if member.name.endswith(".mmdb"):
                    # Extract to temp location
                    tar.extract(member, GEOIP_DIR)
                    # Move to final location
                    extracted_path = GEOIP_DIR / member.name
                    shutil.move(extracted_path, DB_FILE)
                    # Clean up extracted directory
                    dir_to_remove = GEOIP_DIR / member.name.split("/")[0]
                    if dir_to_remove.exists() and dir_to_remove.is_dir():
                        shutil.rmtree(dir_to_remove)
                    break

        # Clean up tarball
        temp_tar.unlink()

        size_mb = DB_FILE.stat().st_size / (1024 * 1024)
        print(f"✅ Download complete!")
        print(f"   Database saved to: {DB_FILE}")
        print(f"   Size: {size_mb:.1f} MB")
        return True

    except Exception as e:
        print(f"\n❌ Download failed: {e}")
        if temp_tar.exists():
            temp_tar.unlink()
        return False


def manual_instructions():
    """Show instructions for manual download"""
    print("\n📖 Manual Download Instructions")
    print("=" * 60)
    print("1. Go to https://dev.maxmind.com/geoip/geolite2-free-geolocation-data")
    print("2. Sign up for a free MaxMind account if you don't have one")
    print("3. Download the 'GeoLite2 City' database in MMDB format")
    print("4. Extract the .tar.gz file")
    print(f"5. Copy the GeoLite2-City.mmdb file to: {DB_FILE}")
    print()


def main():
    print("=" * 60)
    print("MaxMind GeoLite2 Database Downloader")
    print("=" * 60)

    # Check if already exists
    if check_existing():
        choice = input("\nOverwrite existing database? (y/N): ").lower()
        if choice != 'y':
            print("Keeping existing database.")
            return

    print("\nChoose download method:")
    print("1. Direct download from mirror (quick, no account needed)")
    print("2. Download with MaxMind license key (official, latest version)")
    print("3. Manual download instructions")
    print("4. Exit")

    choice = input("\nEnter choice (1-4): ").strip()

    if choice == "1":
        if download_direct():
            print("\n✅ Setup complete! GeoIP service is ready to use.")
        else:
            print("\n⚠️  Download failed. Try another method.")
            manual_instructions()

    elif choice == "2":
        if download_with_license_key():
            print("\n✅ Setup complete! GeoIP service is ready to use.")
        else:
            print("\n⚠️  Download failed. Try direct download or manual method.")

    elif choice == "3":
        manual_instructions()

    else:
        print("Exiting.")


if __name__ == "__main__":
    main()
