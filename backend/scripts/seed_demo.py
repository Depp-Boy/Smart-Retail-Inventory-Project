r"""
CLI script to seed demo accounts for local development.

Usage (from Smart-Retail-Inventory-Project/backend):
    .\.venv\Scripts\python.exe scripts/seed_demo.py
"""

from __future__ import annotations

import sys
from pathlib import Path

# Ensure backend root is importable when invoked as `python scripts/seed_demo.py`
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.services.auth_service import AuthService


def main() -> int:
    settings = get_settings()
    if settings.is_production:
        print("ERROR: Demo seeding is strictly forbidden in production environments.", file=sys.stderr)
        return 1

    print("=== StockSense Demo Account Provisioning ===")
    db = SessionLocal()
    try:
        result = AuthService.seed_demo_accounts(db)
        print(f"Result: {result.get('message', 'Completed')}")
        seeded = result.get("seeded", [])
        if seeded:
            print(f"Created accounts: {', '.join(seeded)}")
        else:
            print("All demo accounts already provisioned (no changes needed).")
        return 0
    except Exception as exc:
        print(f"Database error while seeding demo accounts: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
