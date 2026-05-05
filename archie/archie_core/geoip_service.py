"""
GeoIP Service for Archie Security Center
Uses MaxMind GeoLite2 database for IP geolocation
"""
import geoip2.database
import geoip2.errors
import logging
from pathlib import Path
from typing import Optional, Dict, Any
from dataclasses import dataclass, asdict

logger = logging.getLogger(__name__)


@dataclass
class GeoLocation:
    """IP geolocation data"""
    ip_address: str
    city: Optional[str] = None
    country: Optional[str] = None
    country_code: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_private: bool = False

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary"""
        return asdict(self)

    def __str__(self) -> str:
        """Human-readable location string"""
        if self.is_private:
            return "Private/Local Network"
        if self.city and self.country:
            return f"{self.city}, {self.country}"
        if self.country:
            return self.country
        return "Unknown Location"


class GeoIPService:
    """
    GeoIP lookup service using MaxMind GeoLite2 database
    """

    def __init__(self, db_path: Optional[Path] = None):
        """
        Initialize GeoIP service

        Args:
            db_path: Path to GeoLite2-City.mmdb file. If None, uses default location.
        """
        if db_path is None:
            # Default path: archie_core/geoip/GeoLite2-City.mmdb
            db_path = Path(__file__).parent / "geoip" / "GeoLite2-City.mmdb"

        self.db_path = Path(db_path)
        self._reader = None
        self._cache = {}  # Simple in-memory cache

        # Try to open database
        if self.db_path.exists():
            try:
                self._reader = geoip2.database.Reader(str(self.db_path))
                logger.info(f"✓ GeoIP database loaded from {self.db_path}")
            except Exception as e:
                logger.error(f"Failed to load GeoIP database: {e}")
                self._reader = None
        else:
            logger.warning(
                f"GeoIP database not found at {self.db_path}. "
                "Run 'python scripts/download_geoip.py' to download it."
            )

    def lookup(self, ip_address: str) -> GeoLocation:
        """
        Look up geolocation for an IP address

        Args:
            ip_address: IP address to look up

        Returns:
            GeoLocation object with location data
        """
        # Check cache first
        if ip_address in self._cache:
            return self._cache[ip_address]

        # Handle special IPs
        if self._is_private_ip(ip_address):
            location = GeoLocation(
                ip_address=ip_address,
                city="Local",
                country="Private Network",
                is_private=True
            )
            self._cache[ip_address] = location
            return location

        # Database lookup
        if self._reader is None:
            # Database not available, return unknown location
            location = GeoLocation(
                ip_address=ip_address,
                city=None,
                country="Unknown",
            )
            self._cache[ip_address] = location
            return location

        try:
            response = self._reader.city(ip_address)

            location = GeoLocation(
                ip_address=ip_address,
                city=response.city.name if response.city.name else None,
                country=response.country.name if response.country.name else None,
                country_code=response.country.iso_code if response.country.iso_code else None,
                latitude=response.location.latitude if response.location.latitude else None,
                longitude=response.location.longitude if response.location.longitude else None,
                is_private=False
            )

            # Cache the result
            self._cache[ip_address] = location
            return location

        except geoip2.errors.AddressNotFoundError:
            # IP not in database
            location = GeoLocation(
                ip_address=ip_address,
                city=None,
                country="Unknown",
            )
            self._cache[ip_address] = location
            return location

        except Exception as e:
            logger.error(f"GeoIP lookup failed for {ip_address}: {e}")
            location = GeoLocation(
                ip_address=ip_address,
                city=None,
                country="Unknown",
            )
            self._cache[ip_address] = location
            return location

    def _is_private_ip(self, ip_address: str) -> bool:
        """Check if IP is private/local"""
        try:
            import ipaddress
            ip = ipaddress.ip_address(ip_address)
            return ip.is_private or ip.is_loopback or ip.is_link_local
        except ValueError:
            return False

    def close(self):
        """Close the GeoIP database reader"""
        if self._reader:
            self._reader.close()
            self._reader = None
            logger.info("GeoIP database closed")

    def __enter__(self):
        """Context manager entry"""
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        """Context manager exit"""
        self.close()


# Singleton instance
_geoip_service: Optional[GeoIPService] = None


def get_geoip_service() -> GeoIPService:
    """Get or create the singleton GeoIP service instance"""
    global _geoip_service
    if _geoip_service is None:
        _geoip_service = GeoIPService()
    return _geoip_service


def lookup_ip(ip_address: str) -> GeoLocation:
    """
    Convenience function to look up an IP address

    Args:
        ip_address: IP address to look up

    Returns:
        GeoLocation object
    """
    service = get_geoip_service()
    return service.lookup(ip_address)
