r"""
Comprehensive Demo Seeder for StockSense Smart Retail Inventory Management System.
Idempotent, non-destructive, respects existing data, and seeds:
- 10 Locations (2 Main WH, 3 Sub WH, 5 Retail Shops)
- ShopWarehouse preferred and fallback associations
- 8 Demo Users across all 4 roles (password: demo123)
- ~50 Products across 10 realistic categories
- 160+ Inventory records across locations
- 200 Historical Sales across 60 days
- 20+ Replenishment Orders
- 15 Allocations & Reservations
- 10 Dispatches across all statuses
- 15 Worker Tasks with checklist items
- 6 Warehouse-to-Warehouse Stock Transfers
- 15 Operational Alerts
- Baseline Demand Forecasts generated via ForecastService
- MongoDB Audit Events logged

Usage:
    .\.venv\Scripts\python.exe scripts/seed_comprehensive_demo.py
"""

from __future__ import annotations

import sys
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import get_settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.alert import Alert
from app.models.allocation import OrderAllocation
from app.models.dispatch import Dispatch, DispatchItem
from app.models.forecast import Forecast
from app.models.inventory import Inventory
from app.models.location import Location
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.reservation import StockReservation
from app.models.sale import Sale, SaleItem
from app.models.shop_warehouse import ShopWarehouse
from app.models.stock_transfer import StockTransfer
from app.models.user import User
from app.models.worker_task import WorkerTask, WorkerTaskItem
from app.schemas.forecast import ForecastGenerateRequest
from app.services.audit_service import AuditLogService
from app.services.forecast_service import ForecastService

TWO_PLACES = Decimal("0.01")


class DemoSeeder:
    def __init__(self, db):
        self.db = db
        self.stats = {
            "locations": {"created": 0, "skipped": 0, "failed": 0},
            "shop_warehouse": {"created": 0, "skipped": 0, "failed": 0},
            "users": {"created": 0, "skipped": 0, "failed": 0},
            "products": {"created": 0, "skipped": 0, "failed": 0},
            "inventory": {"created": 0, "skipped": 0, "failed": 0},
            "sales": {"created": 0, "skipped": 0, "failed": 0},
            "sale_items": {"created": 0, "skipped": 0, "failed": 0},
            "orders": {"created": 0, "skipped": 0, "failed": 0},
            "order_items": {"created": 0, "skipped": 0, "failed": 0},
            "allocations": {"created": 0, "skipped": 0, "failed": 0},
            "reservations": {"created": 0, "skipped": 0, "failed": 0},
            "dispatches": {"created": 0, "skipped": 0, "failed": 0},
            "dispatch_items": {"created": 0, "skipped": 0, "failed": 0},
            "worker_tasks": {"created": 0, "skipped": 0, "failed": 0},
            "worker_task_items": {"created": 0, "skipped": 0, "failed": 0},
            "stock_transfers": {"created": 0, "skipped": 0, "failed": 0},
            "alerts": {"created": 0, "skipped": 0, "failed": 0},
            "forecasts": {"created": 0, "skipped": 0, "failed": 0},
        }
        self.locations_map: Dict[str, Location] = {}
        self.products_map: Dict[str, Product] = {}
        self.users_map: Dict[str, User] = {}

    def run(self):
        print("Starting Comprehensive Demo Seeder...")
        self.seed_locations()
        self.seed_shop_warehouse_links()
        self.seed_users()
        self.seed_products()
        self.seed_inventory()
        self.seed_historical_sales()
        self.seed_orders_and_fulfillment()
        self.seed_worker_tasks()
        self.seed_stock_transfers()
        self.seed_alerts()
        self.seed_forecasts()
        print("Comprehensive Demo Seeder completed.")

    # ---------------------------------------------------------
    # 1. Locations
    # ---------------------------------------------------------
    def seed_locations(self):
        print("\n--- 1. Seeding Locations ---")
        # Load all existing locations into memory first
        for loc in self.db.query(Location).all():
            self.locations_map[loc.location_name] = loc

        # 1. Main Warehouses
        main_wh_specs = [
            ("Apex Central Logistics Hub", "MAIN_WAREHOUSE", "Industrial Area, Sector 5, Bangalore", None),
            ("Deccan Regional Distribution Center", "MAIN_WAREHOUSE", "KIADB Industrial Area, Hoskote, Bangalore", None),
        ]
        # Reuse existing Loc 1 if it has a different name
        loc1 = self.db.query(Location).filter(Location.location_id == 1).first()
        if loc1 and "Apex Central Logistics Hub" not in self.locations_map:
            old_name = loc1.location_name
            loc1.location_name = "Apex Central Logistics Hub"
            self.db.flush()
            if old_name in self.locations_map:
                del self.locations_map[old_name]
            self.locations_map[loc1.location_name] = loc1
            print(f"  [REUSED] Location 1 mapped to Apex Central Logistics Hub", flush=True)

        # Reuse existing Loc 3 if it exists and Deccan Regional is not yet defined
        loc3 = self.db.query(Location).filter(Location.location_id == 3).first()
        if loc3 and "Deccan Regional Distribution Center" not in self.locations_map:
            old_name = loc3.location_name
            loc3.location_name = "Deccan Regional Distribution Center"
            self.db.flush()
            if old_name in self.locations_map:
                del self.locations_map[old_name]
            self.locations_map[loc3.location_name] = loc3
            print(f"  [REUSED] Location 3 mapped to Deccan Regional Distribution Center", flush=True)

        for name, ltype, addr, parent_name in main_wh_specs:
            if name not in self.locations_map:
                loc = Location(location_name=name, location_type=ltype, address=addr, parent_location_id=None)
                self.db.add(loc)
                self.db.flush()
                self.locations_map[name] = loc
                self.stats["locations"]["created"] += 1
                print(f"  [CREATED] Main Warehouse: {name} (ID: {loc.location_id})")
            else:
                self.stats["locations"]["skipped"] += 1
                print(f"  [SKIPPED] Main Warehouse: {name} exists (ID: {self.locations_map[name].location_id})")

        apex_wh = self.locations_map["Apex Central Logistics Hub"]
        deccan_wh = self.locations_map["Deccan Regional Distribution Center"]

        # 2. Sub-Warehouses (with parent link)
        sub_wh_specs = [
            ("North Bangalore Fulfillment Center", "SUB_WAREHOUSE", "Hebbal Industrial Estate, Bangalore", apex_wh.location_id),
            ("Whitefield Rapid Hub", "SUB_WAREHOUSE", "Export Promotion Industrial Park, Whitefield, Bangalore", apex_wh.location_id),
            ("Electronic City Logistics Depot", "SUB_WAREHOUSE", "Phase 1, Electronic City, Bangalore", deccan_wh.location_id),
        ]
        for name, ltype, addr, parent_id in sub_wh_specs:
            if name not in self.locations_map:
                loc = Location(location_name=name, location_type=ltype, address=addr, parent_location_id=parent_id)
                self.db.add(loc)
                self.db.flush()
                self.locations_map[name] = loc
                self.stats["locations"]["created"] += 1
                print(f"  [CREATED] Sub-Warehouse: {name} (ID: {loc.location_id}, Parent: {parent_id})")
            else:
                self.stats["locations"]["skipped"] += 1
                print(f"  [SKIPPED] Sub-Warehouse: {name} exists (ID: {self.locations_map[name].location_id})")

        # 3. Retail Shops
        shop_specs = [
            ("Sri Lakshmi Retail Provisions", "SHOP", "14 5th Main Road, Malleshwaram, Bangalore"),
            ("FreshKart Supermarket Indiranagar", "SHOP", "84 100ft Road, Indiranagar, Bangalore"),
            ("GreenGrocer Organic Mart Jayanagar", "SHOP", "22 4th Block, Jayanagar, Bangalore"),
            ("DailyNeeds Grocery Koramangala", "SHOP", "105 5th Block, Koramangala, Bangalore"),
            ("MetroBazaar Supermarket HSR", "SHOP", "45 Sector 2, HSR Layout, Bangalore"),
        ]
        for name, ltype, addr in shop_specs:
            if name not in self.locations_map:
                loc = Location(location_name=name, location_type=ltype, address=addr, parent_location_id=None)
                self.db.add(loc)
                self.db.flush()
                self.locations_map[name] = loc
                self.stats["locations"]["created"] += 1
                print(f"  [CREATED] Shop: {name} (ID: {loc.location_id})")
            else:
                self.stats["locations"]["skipped"] += 1
                print(f"  [SKIPPED] Shop: {name} exists (ID: {self.locations_map[name].location_id})")

        self.db.commit()

    # ---------------------------------------------------------
    # 2. Shop-Warehouse Links
    # ---------------------------------------------------------
    def seed_shop_warehouse_links(self):
        print("\n--- 2. Seeding Shop-Warehouse Associations ---")
        apex_wh = self.locations_map["Apex Central Logistics Hub"]
        deccan_wh = self.locations_map["Deccan Regional Distribution Center"]

        shop_names = [
            "Sri Lakshmi Retail Provisions",
            "FreshKart Supermarket Indiranagar",
            "GreenGrocer Organic Mart Jayanagar",
            "DailyNeeds Grocery Koramangala",
            "MetroBazaar Supermarket HSR",
        ]

        for idx, sname in enumerate(shop_names):
            shop = self.locations_map[sname]
            # Primary preferred warehouse
            preferred_wh = apex_wh if idx % 2 == 0 else deccan_wh
            fallback_wh = deccan_wh if idx % 2 == 0 else apex_wh

            existing_preferred = (
                self.db.query(ShopWarehouse)
                .filter(ShopWarehouse.shop_id == shop.location_id, ShopWarehouse.is_preferred == True)
                .first()
            )
            if not existing_preferred:
                link1 = ShopWarehouse(
                    shop_id=shop.location_id,
                    warehouse_id=preferred_wh.location_id,
                    is_preferred=True,
                    priority=1,
                )
                self.db.add(link1)
                self.stats["shop_warehouse"]["created"] += 1
                print(f"  [CREATED] {sname} -> Preferred: {preferred_wh.location_name}")
            else:
                self.stats["shop_warehouse"]["skipped"] += 1

            # Fallback warehouse link
            existing_fallback = (
                self.db.query(ShopWarehouse)
                .filter(ShopWarehouse.shop_id == shop.location_id, ShopWarehouse.warehouse_id == fallback_wh.location_id)
                .first()
            )
            if not existing_fallback and preferred_wh.location_id != fallback_wh.location_id:
                link2 = ShopWarehouse(
                    shop_id=shop.location_id,
                    warehouse_id=fallback_wh.location_id,
                    is_preferred=False,
                    priority=2,
                )
                self.db.add(link2)
                self.stats["shop_warehouse"]["created"] += 1
                print(f"  [CREATED] {sname} -> Fallback: {fallback_wh.location_name}")
            else:
                self.stats["shop_warehouse"]["skipped"] += 1

        self.db.commit()

    # ---------------------------------------------------------
    # 3. Users (8 Demo Accounts)
    # ---------------------------------------------------------
    def seed_users(self):
        print("\n--- 3. Seeding Demo Users ---")
        apex_wh = self.locations_map["Apex Central Logistics Hub"]
        deccan_wh = self.locations_map["Deccan Regional Distribution Center"]
        shop1 = self.locations_map["Sri Lakshmi Retail Provisions"]
        shop2 = self.locations_map["FreshKart Supermarket Indiranagar"]
        shop3 = self.locations_map["GreenGrocer Organic Mart Jayanagar"]

        user_specs = [
            # 1. Admin
            ("admin@demo.com", "System Administrator", "ADMIN", None, "+91 99999 88888"),
            # 2. Warehouse Managers
            ("manager@demo.com", "Rajesh Kumar Verma", "WAREHOUSE_MANAGER", apex_wh.location_id, "+91 98765 43210"),
            ("manager2@demo.com", "Pooja Sundaram", "WAREHOUSE_MANAGER", deccan_wh.location_id, "+91 98765 43211"),
            # 3. Warehouse Workers
            ("worker@demo.com", "Suresh Gowda", "WAREHOUSE_WORKER", apex_wh.location_id, "+91 91234 56789"),
            ("worker2@demo.com", "Manoj Kumar", "WAREHOUSE_WORKER", deccan_wh.location_id, "+91 91234 56780"),
            # 4. Shop Owners
            ("shop@demo.com", "Chethan Suhas", "SHOP_OWNER", shop1.location_id, "+91 98451 90812"),
            ("shop2@demo.com", "Ananya Sharma", "SHOP_OWNER", shop2.location_id, "+91 98451 90813"),
            ("shop3@demo.com", "Vikram Patil", "SHOP_OWNER", shop3.location_id, "+91 98451 90814"),
        ]

        pwd_hash = hash_password("demo123")

        for email, name, role, loc_id, phone in user_specs:
            user = self.db.query(User).filter(User.email == email).first()
            if not user:
                user = User(
                    email=email,
                    name=name,
                    role=role,
                    location_id=loc_id,
                    phone=phone,
                    password_hash=pwd_hash,
                )
                self.db.add(user)
                self.db.flush()
                self.stats["users"]["created"] += 1
                print(f"  [CREATED] User: {email} ({role}) -> LocID: {loc_id}")
            else:
                # Ensure location_id is up to date if previously missing
                if loc_id is not None and user.location_id != loc_id:
                    user.location_id = loc_id
                    self.db.flush()
                self.stats["users"]["skipped"] += 1
                print(f"  [SKIPPED] User: {email} exists (ID: {user.user_id})")
            self.users_map[email] = user

        self.db.commit()

    # ---------------------------------------------------------
    # 4. Products (~50 Products across 10 Categories)
    # ---------------------------------------------------------
    def seed_products(self):
        print("\n--- 4. Seeding Products Catalog ---")
        # Load existing products
        for p in self.db.query(Product).all():
            self.products_map[p.sku] = p

        product_specs = [
            # 1. Grains & Cereals
            ("Sona Masoori Rice 25kg", "GRN-RICE-25K", "Grains & Cereals", "Bag", "1450.00", "1200.00", "20.00", "Aged premium Sona Masoori raw rice", "Cool & Dry"),
            ("Whole Wheat Atta 10kg", "FLR-WHT-10K", "Grains & Cereals", "Bag", "420.00", "350.00", "15.00", "100% stone ground whole wheat flour", "Dry"),
            ("Royal Basmati Rice 5kg", "GRN-BASM-05K", "Grains & Cereals", "Bag", "650.00", "520.00", "15.00", "Long grain aromatic basmati rice", "Cool & Dry"),
            ("Organic Thick Poha 1kg", "GRN-POHA-01K", "Grains & Cereals", "Packet", "65.00", "50.00", "25.00", "Flattened rice flakes", "Dry"),
            ("Roasted Sooji Rava 1kg", "GRN-SOOJ-01K", "Grains & Cereals", "Packet", "55.00", "42.00", "20.00", "Pre-roasted granulated wheat semolina", "Airtight"),
            ("Rolled Wholegrain Oats 1kg", "GRN-OATS-01K", "Grains & Cereals", "Pouch", "180.00", "140.00", "15.00", "High fiber breakfast rolled oats", "Cool & Dry"),

            # 2. Pulses & Lentils
            ("Organic Toor Dal 1kg", "PLS-TOOR-01K", "Pulses & Lentils", "Packet", "165.00", "130.00", "30.00", "Unpolished split pigeon peas", "Dry"),
            ("Split Moong Dal 1kg", "PLS-MUNG-01K", "Pulses & Lentils", "Packet", "140.00", "115.00", "25.00", "High protein yellow moong lentils", "Dry"),
            ("Whole Urad Dal 1kg", "PLS-URAD-01K", "Pulses & Lentils", "Packet", "155.00", "125.00", "20.00", "Black gram lentils for batter & cooking", "Dry"),
            ("Chana Dal Premium 1kg", "PLS-CHNA-01K", "Pulses & Lentils", "Packet", "110.00", "88.00", "25.00", "Split Bengal gram", "Dry"),
            ("Red Masoor Dal 1kg", "PLS-MASR-01K", "Pulses & Lentils", "Packet", "120.00", "95.00", "20.00", "Pink lentils quick cooking", "Dry"),
            ("Kashmiri Rajma 1kg", "PLS-RJMA-01K", "Pulses & Lentils", "Packet", "190.00", "150.00", "15.00", "Premium red kidney beans", "Dry"),
            ("Kabuli Chana Jumbo 1kg", "PLS-KBLI-01K", "Pulses & Lentils", "Packet", "175.00", "138.00", "20.00", "Large white chickpeas", "Dry"),

            # 3. Edible Oils & Ghee
            ("Pure Refined Sunflower Oil 1L", "OIL-SUN-01L", "Edible Oils", "Pouch", "135.00", "110.00", "25.00", "Light fortified cooking oil", "Room Temp"),
            ("Cold Pressed Mustard Oil 1L", "OIL-MSTD-01L", "Edible Oils", "Bottle", "175.00", "140.00", "20.00", "Kachi ghani pungent mustard oil", "Dark Cool"),
            ("Pure Cow Ghee 500ml", "OIL-GHEE-500M", "Edible Oils", "Jar", "340.00", "280.00", "15.00", "Traditional clarified butter", "Room Temp"),
            ("Virgin Coconut Oil 500ml", "OIL-COCO-500M", "Edible Oils", "Bottle", "210.00", "165.00", "15.00", "Cold-pressed multipurpose coconut oil", "Room Temp"),
            ("Refined Groundnut Oil 1L", "OIL-PEAN-01L", "Edible Oils", "Pouch", "160.00", "128.00", "20.00", "Peanut oil for deep frying", "Room Temp"),

            # 4. Spices & Seasonings
            ("Turmeric Powder 200g", "SPC-TURM-200G", "Spices", "Packet", "45.00", "32.00", "30.00", "High curcumin golden turmeric", "Dry"),
            ("Kashmiri Red Chilli Powder 200g", "SPC-CHIL-200G", "Spices", "Packet", "75.00", "55.00", "30.00", "Vibrant color mild heat chilli", "Dry"),
            ("Coriander Powder 200g", "SPC-CORI-200G", "Spices", "Packet", "50.00", "36.00", "25.00", "Freshly milled dhaniya powder", "Dry"),
            ("Garam Masala Blend 100g", "SPC-GARM-100G", "Spices", "Box", "85.00", "62.00", "20.00", "Aromatic 12-spice blend", "Airtight"),
            ("Whole Cumin Seeds 200g", "SPC-JEER-200G", "Spices", "Packet", "95.00", "72.00", "25.00", "Fragrant jeera seeds", "Dry"),
            ("Black Mustard Seeds 200g", "SPC-MSTD-200G", "Spices", "Packet", "38.00", "26.00", "25.00", "Rai for tempering", "Dry"),
            ("Black Peppercorns 100g", "SPC-PEPR-100G", "Spices", "Pouch", "110.00", "82.00", "15.00", "Tellicherry whole black pepper", "Dry"),
            ("Green Cardamom Pods 50g", "SPC-ELCH-050G", "Spices", "Pouch", "160.00", "120.00", "10.00", "Fragrant 8mm green elaichi", "Airtight"),

            # 5. Sweeteners & Staples
            ("Refined White Sugar 1kg", "SWT-SUGR-01K", "Sweeteners", "Packet", "48.00", "38.00", "50.00", "Sulfur-free crystal sugar", "Dry"),
            ("Organic Jaggery Block 1kg", "SWT-JAGR-01K", "Sweeteners", "Block", "85.00", "64.00", "20.00", "Chemical-free unrefined cane jaggery", "Cool Dry"),
            ("Pure Forest Honey 500g", "SWT-HONY-500G", "Sweeteners", "Jar", "225.00", "170.00", "15.00", "100% natural raw honey", "Room Temp"),
            ("Iodized Table Salt 1kg", "STP-SALT-01K", "Sweeteners", "Packet", "25.00", "18.00", "60.00", "Vacuum evaporated iodized salt", "Dry"),
            ("Himalayan Pink Rock Salt 1kg", "STP-PINK-01K", "Sweeteners", "Pouch", "70.00", "48.00", "20.00", "Mineral-rich pink salt", "Dry"),

            # 6. Beverages & Breakfast
            ("Assam CTC Black Tea 500g", "BEV-ATEA-500G", "Beverages", "Box", "210.00", "160.00", "25.00", "Strong orthodox CTC tea granules", "Airtight"),
            ("South Indian Filter Coffee 250g", "BEV-COFF-250G", "Beverages", "Pouch", "145.00", "110.00", "20.00", "80:20 Coffee Chicory traditional blend", "Airtight"),
            ("Organic Green Tea 25 Bags", "BEV-GTEA-025B", "Beverages", "Box", "165.00", "120.00", "15.00", "Antioxidant rich pyramid tea bags", "Dry"),
            ("Malted Chocolate Drink Mix 500g", "BEV-MALT-500G", "Beverages", "Jar", "240.00", "190.00", "15.00", "Nutrition malt powder for milk", "Dry"),

            # 7. Snacks, Biscuits & Dry Fruits
            ("California Almonds 500g", "SNK-ALMD-500G", "Snacks", "Pouch", "440.00", "350.00", "15.00", "Crunchy raw whole almonds", "Airtight"),
            ("Goa Whole Cashews 500g", "SNK-CASH-500G", "Snacks", "Pouch", "490.00", "390.00", "15.00", "W320 premium whole cashews", "Airtight"),
            ("Roasted Salted Pistachios 250g", "SNK-PIST-250G", "Snacks", "Pouch", "310.00", "240.00", "12.00", "In-shell Californian pistachios", "Airtight"),
            ("Traditional Marie Biscuits 300g", "SNK-MARI-300G", "Snacks", "Packet", "40.00", "30.00", "40.00", "Crisp tea time biscuits", "Dry"),
            ("Cardamom Tea Rusk Toast 400g", "SNK-RUSK-400G", "Snacks", "Packet", "60.00", "45.00", "30.00", "Twice-baked crispy wheat toast", "Dry"),

            # 8. Dairy & Packaged Perishables
            ("Toned Cow Milk UHT 1L", "DRY-MILK-01L", "Dairy", "Tetra", "72.00", "58.00", "35.00", "Long life homogenized toned milk", "Room Temp"),
            ("Pure Salted Butter 500g", "DRY-BUTE-500G", "Dairy", "Box", "275.00", "225.00", "15.00", "Creamy pasteurized salted table butter", "Refrigerated"),
            ("Fresh Malai Paneer 200g", "DRY-PANR-200G", "Dairy", "Vacuum", "95.00", "75.00", "20.00", "Soft cottage cheese block", "Refrigerated"),
            ("Processed Cheese Slices 200g", "DRY-CHSE-200G", "Dairy", "Pack", "140.00", "110.00", "15.00", "10 individually wrapped slices", "Refrigerated"),

            # 9. Personal Care
            ("Herbal Sandalwood Bath Soap 125g", "PRC-SOAP-125G", "Personal Care", "Bar", "48.00", "35.00", "30.00", "Grade 1 natural vegetable oil soap", "Dry"),
            ("Anti-Dandruff Shampoo 340ml", "PRC-SHMP-340M", "Personal Care", "Bottle", "260.00", "195.00", "15.00", "Zinc pyrithione daily scalp care", "Room Temp"),
            ("Herbal Complete Toothpaste 150g", "PRC-TPST-150G", "Personal Care", "Tube", "95.00", "70.00", "25.00", "Clove & neem active protection", "Room Temp"),

            # 10. Household & Cleaning
            ("Concentrated Dishwash Gel 500ml", "HSH-DISH-500M", "Home Care", "Bottle", "115.00", "85.00", "20.00", "Lemon degreasing formula", "Room Temp"),
            ("Matte Finish Floor Cleaner 1L", "HSH-FLOR-01L", "Home Care", "Bottle", "145.00", "105.00", "20.00", "Pine disinfectant surface cleaner", "Room Temp"),
            ("Front Load Detergent Powder 2kg", "HSH-DETG-02K", "Home Care", "Bag", "380.00", "295.00", "15.00", "Enzyme active machine wash powder", "Dry"),
        ]

        for name, sku, cat, unit, price, cost, reorder, desc, storage in product_specs:
            if sku not in self.products_map:
                prod = Product(
                    product_name=name,
                    sku=sku,
                    category=cat,
                    unit=unit,
                    price=Decimal(price),
                    cost_price=Decimal(cost),
                    reorder_threshold=Decimal(reorder),
                    description=desc,
                    storage_conditions=storage,
                )
                self.db.add(prod)
                self.db.flush()
                self.products_map[sku] = prod
                self.stats["products"]["created"] += 1
                print(f"  [CREATED] Product: {sku} - {name} ({cat})")
            else:
                self.stats["products"]["skipped"] += 1

        self.db.commit()
        print(f"Total Products in Catalog: {len(self.products_map)}")

    # ---------------------------------------------------------
    # 5. Inventory (160+ records across locations)
    # ---------------------------------------------------------
    def seed_inventory(self):
        print("\n--- 5. Seeding Inventory Across Locations ---", flush=True)
        all_products = list({p.product_id: p for p in self.products_map.values()}.values())
        unique_locations = {loc.location_id: loc for loc in self.locations_map.values()}
        all_locations = list(unique_locations.values())

        # Load all existing (location_id, product_id) pairs into memory
        existing_inv_keys = {
            (r[0], r[1])
            for r in self.db.query(Inventory.location_id, Inventory.product_id).all()
        }

        # Configured items for intentional low stock / out of stock demonstration
        low_stock_skus = {"PLS-TOOR-01K", "OIL-SUN-01L", "SPC-TURM-200G", "SWT-SUGR-01K", "DRY-BUTE-500G"}
        out_of_stock_skus = {"GRN-BASM-05K", "SNK-ALMD-500G"}

        for loc in all_locations:
            # Main Warehouses get all products
            if loc.location_type == "MAIN_WAREHOUSE":
                prods_to_stock = all_products
                base_qty = Decimal("800.00")
            elif loc.location_type == "SUB_WAREHOUSE":
                # Sub-warehouses get 35 products
                prods_to_stock = all_products[:35]
                base_qty = Decimal("250.00")
            else:  # SHOP
                # Shops get 30 products
                prods_to_stock = all_products[:30]
                base_qty = Decimal("65.00")

            for p in prods_to_stock:
                key = (loc.location_id, p.product_id)
                if key in existing_inv_keys:
                    self.stats["inventory"]["skipped"] += 1
                    continue

                # Determine stock quantity
                if loc.location_type == "SHOP" and p.sku in out_of_stock_skus:
                    target_qty = Decimal("0.00")
                    target_reserved = Decimal("0.00")
                elif loc.location_type == "SHOP" and p.sku in low_stock_skus:
                    # Quantity below reorder threshold
                    target_qty = max(Decimal("2.00"), Decimal(str(p.reorder_threshold)) - Decimal("8.00"))
                    target_reserved = Decimal("0.00")
                else:
                    target_qty = base_qty + Decimal((p.product_id * 7) % 40)
                    target_reserved = Decimal("0.00")

                inv = Inventory(
                    location_id=loc.location_id,
                    product_id=p.product_id,
                    quantity=target_qty,
                    reserved_quantity=target_reserved,
                )
                self.db.add(inv)
                existing_inv_keys.add(key)
                self.stats["inventory"]["created"] += 1

            self.db.commit()

        total_inv = self.db.query(Inventory).count()
        print(f"Total Inventory Records in DB: {total_inv}", flush=True)

    # ---------------------------------------------------------
    # 6. Historical Sales (200 records spanning 60 days)
    # ---------------------------------------------------------
    def seed_historical_sales(self):
        print("\n--- 6. Seeding Historical Sales (60-day distribution) ---")
        shops = [l for l in self.locations_map.values() if l.location_type == "SHOP"]
        all_products = list(self.products_map.values())
        now = datetime.now(timezone.utc)

        customer_pool = [
            ("Ramesh Rao", "+91 98450 11223"),
            ("Sunita Menon", "+91 98450 22334"),
            ("Girish Bhat", "+91 98450 33445"),
            ("Deepa Hegde", "+91 98450 44556"),
            ("Mohan Das", "+91 98450 55667"),
            ("Lakshmi Narayan", "+91 98450 66778"),
            ("Prashanth K", "+91 98450 77889"),
            ("Vidya Shankar", "+91 98450 88990"),
        ]

        payment_methods = ["UPI", "CASH", "CARD", "UPI", "CASH"]

        for shop_idx, shop in enumerate(shops):
            existing_count = self.db.query(Sale).filter(Sale.shop_id == shop.location_id).count()
            if existing_count >= 40:
                print(f"  [SKIPPED] Shop {shop.location_name} already has {existing_count} sales.")
                self.stats["sales"]["skipped"] += existing_count
                continue

            needed_sales = 40 - existing_count
            print(f"  Generating {needed_sales} sales for {shop.location_name} across 60 days...")

            for i in range(needed_sales):
                # Spread out sales across 59 days
                days_ago = max(1, int((i / needed_sales) * 58) + 1)
                sale_time = now - timedelta(days=days_ago, hours=(i * 3) % 12, minutes=(i * 17) % 60)

                cust_name, cust_phone = customer_pool[(shop_idx + i) % len(customer_pool)]
                pay_method = payment_methods[(shop_idx + i) % len(payment_methods)]

                sale = Sale(
                    shop_id=shop.location_id,
                    sale_date=sale_time,
                    customer_name=cust_name,
                    customer_phone=cust_phone,
                    payment_method=pay_method,
                    subtotal=Decimal("0.00"),
                    tax_amount=Decimal("0.00"),
                    discount_amount=Decimal("0.00"),
                    total_amount=Decimal("0.00"),
                    status="COMPLETED",
                )
                self.db.add(sale)
                self.db.flush()

                # Add 1 to 4 items to the sale
                item_count = (i % 3) + 1
                subtotal = Decimal("0.00")
                for j in range(item_count):
                    prod = all_products[(shop_idx * 5 + i * 2 + j) % len(all_products)]
                    qty = Decimal(str((j % 3) + 1))
                    unit_price = prod.price

                    item = SaleItem(
                        sale_id=sale.sale_id,
                        product_id=prod.product_id,
                        quantity=qty,
                        unit_price=unit_price,
                    )
                    self.db.add(item)
                    subtotal += (qty * unit_price)
                    self.stats["sale_items"]["created"] += 1

                tax = (subtotal * Decimal("0.05")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                sale.subtotal = subtotal
                sale.tax_amount = tax
                sale.total_amount = subtotal + tax
                self.stats["sales"]["created"] += 1

        self.db.commit()
        total_sales = self.db.query(Sale).count()
        print(f"Total Sales in DB: {total_sales}")

    # ---------------------------------------------------------
    # 7. Replenishment Orders, Allocations & Dispatches
    # ---------------------------------------------------------
    def seed_orders_and_fulfillment(self):
        print("\n--- 7. Seeding Orders, Allocations, Reservations & Dispatches ---")
        shops = [l for l in self.locations_map.values() if l.location_type == "SHOP"]
        apex_wh = self.locations_map["Apex Central Logistics Hub"]
        admin_user = self.users_map["admin@demo.com"]
        all_products = list(self.products_map.values())
        now = datetime.now(timezone.utc)

        existing_orders_count = self.db.query(Order).count()
        target_orders = 22
        orders_to_create = max(0, target_orders - existing_orders_count)

        statuses = [
            "FULFILLED", "FULFILLED", "FULFILLED", "FULFILLED", "FULFILLED",
            "PROCESSING", "PROCESSING", "PROCESSING",
            "PARTIALLY_FULFILLED", "PARTIALLY_FULFILLED",
            "PENDING", "PENDING", "PENDING", "CANCELLED",
        ]

        print(f"Creating {orders_to_create} new orders (current: {existing_orders_count})...")

        for idx in range(orders_to_create):
            shop = shops[idx % len(shops)]
            order_status = statuses[idx % len(statuses)]
            order_date = now - timedelta(days=max(1, 25 - idx))

            order = Order(
                shop_id=shop.location_id,
                order_date=order_date,
                status=order_status,
                total_amount=Decimal("0.00"),
                expected_delivery=order_date + timedelta(days=2),
            )
            self.db.add(order)
            self.db.flush()
            self.stats["orders"]["created"] += 1

            dispatch = None
            if idx < 10 and order_status in ("FULFILLED", "PROCESSING"):
                disp_code = f"DSP-DEMO-{1000 + idx}"
                existing_disp = self.db.query(Dispatch).filter(Dispatch.dispatch_code == disp_code).first()
                if not existing_disp:
                    disp_status_map = ["DELIVERED", "DELIVERED", "IN_TRANSIT", "IN_TRANSIT", "READY", "PACKING", "PENDING"]
                    d_status = disp_status_map[idx % len(disp_status_map)]
                    dispatch = Dispatch(
                        dispatch_code=disp_code,
                        order_id=order.order_id,
                        source_location_id=apex_wh.location_id,
                        created_by_user_id=admin_user.user_id,
                        status=d_status,
                        dispatch_date=order_date + timedelta(days=1),
                        tracking_reference=f"TRK-BLR-{9000 + idx}",
                        notes="Standard road freight dispatch",
                    )
                    self.db.add(dispatch)
                    self.db.flush()
                    self.stats["dispatches"]["created"] += 1
                else:
                    dispatch = existing_disp

            # 2 order items
            total_amt = Decimal("0.00")
            for item_idx in range(2):
                prod = all_products[(idx * 3 + item_idx) % len(all_products)]
                qty_req = Decimal("20.00") + Decimal(str(item_idx * 10))
                qty_alloc = qty_req if order_status in ("FULFILLED", "PROCESSING") else Decimal("0.00")

                order_item = OrderItem(
                    order_id=order.order_id,
                    product_id=prod.product_id,
                    quantity_requested=qty_req,
                    quantity_allocated=qty_alloc,
                )
                self.db.add(order_item)
                self.db.flush()
                self.stats["order_items"]["created"] += 1
                total_amt += (qty_req * prod.price)

                # Create allocation & reservation if allocated
                if qty_alloc > 0:
                    alloc = OrderAllocation(
                        order_item_id=order_item.order_item_id,
                        source_location_id=apex_wh.location_id,
                        allocated_quantity=qty_alloc,
                        status="ALLOCATED" if order_status == "PROCESSING" else "DELIVERED",
                    )
                    self.db.add(alloc)
                    self.db.flush()
                    self.stats["allocations"]["created"] += 1

                    res = StockReservation(
                        allocation_id=alloc.allocation_id,
                        quantity_reserved=qty_alloc,
                        reserved_at=order_date,
                        expires_at=order_date + timedelta(days=5),
                        status="CONFIRMED" if order_status == "PROCESSING" else "RELEASED",
                    )
                    self.db.add(res)
                    self.stats["reservations"]["created"] += 1

                    if dispatch:
                        d_item = DispatchItem(
                            dispatch_id=dispatch.dispatch_id,
                            allocation_id=alloc.allocation_id,
                            product_id=prod.product_id,
                            quantity=qty_alloc,
                        )
                        self.db.add(d_item)
                        self.stats["dispatch_items"]["created"] += 1

            order.total_amount = total_amt

        self.db.commit()
        print(f"Total Orders in DB: {self.db.query(Order).count()}")
        print(f"Total Dispatches in DB: {self.db.query(Dispatch).count()}")

    # ---------------------------------------------------------
    # 8. Worker Tasks (15 tasks with items)
    # ---------------------------------------------------------
    def seed_worker_tasks(self):
        print("\n--- 8. Seeding Worker Tasks ---")
        worker = self.users_map["worker@demo.com"]
        manager = self.users_map["manager@demo.com"]
        all_products = list(self.products_map.values())
        allocations = self.db.query(OrderAllocation).all()
        now = datetime.now(timezone.utc)

        existing_tasks_count = self.db.query(WorkerTask).count()
        target_tasks = 16
        needed = max(0, target_tasks - existing_tasks_count)

        task_types = ["PICKING", "PACKING", "DISPATCH"]
        task_statuses = ["COMPLETED", "IN_PROGRESS", "PENDING", "COMPLETED"]

        for idx in range(needed):
            code = f"TSK-DEMO-{2000 + idx}"
            existing = self.db.query(WorkerTask).filter(WorkerTask.task_code == code).first()
            if existing:
                continue

            t_type = task_types[idx % len(task_types)]
            t_status = task_statuses[idx % len(task_statuses)]
            alloc_ref = allocations[idx % len(allocations)].allocation_id if allocations else None

            task = WorkerTask(
                task_code=code,
                assigned_worker_id=worker.user_id,
                assigned_by_user_id=manager.user_id,
                allocation_id=alloc_ref,
                task_type=t_type,
                priority="HIGH" if idx % 3 == 0 else "NORMAL",
                status=t_status,
                due_at=now + timedelta(days=1),
                instructions=f"Handle warehouse {t_type.lower()} operation for order fulfillment.",
                created_at=now - timedelta(days=max(1, 10 - idx)),
                completed_at=now - timedelta(days=max(1, 9 - idx)) if t_status == "COMPLETED" else None,
            )
            self.db.add(task)
            self.db.flush()
            self.stats["worker_tasks"]["created"] += 1

            # Add 2 items per task
            for j in range(2):
                p = all_products[(idx * 2 + j) % len(all_products)]
                qty = Decimal("25.00")
                comp_qty = qty if t_status == "COMPLETED" else (Decimal("10.00") if t_status == "IN_PROGRESS" else Decimal("0.00"))
                t_item = WorkerTaskItem(
                    task_id=task.task_id,
                    product_id=p.product_id,
                    quantity=qty,
                    completed_quantity=comp_qty,
                )
                self.db.add(t_item)
                self.stats["worker_task_items"]["created"] += 1

        self.db.commit()
        print(f"Total Worker Tasks in DB: {self.db.query(WorkerTask).count()}")

    # ---------------------------------------------------------
    # 9. Stock Transfers (6 inter-warehouse transfers)
    # ---------------------------------------------------------
    def seed_stock_transfers(self):
        print("\n--- 9. Seeding Stock Transfers ---")
        apex_wh = self.locations_map["Apex Central Logistics Hub"]
        deccan_wh = self.locations_map["Deccan Regional Distribution Center"]
        sub_wh = self.locations_map["North Bangalore Fulfillment Center"]
        all_products = list(self.products_map.values())
        now = datetime.now(timezone.utc)

        existing_transfers = self.db.query(StockTransfer).count()
        if existing_transfers >= 6:
            print(f"  [SKIPPED] Already have {existing_transfers} stock transfers.")
            return

        transfer_specs = [
            (apex_wh.location_id, sub_wh.location_id, all_products[0].product_id, Decimal("100.00"), "COMPLETED", 5),
            (apex_wh.location_id, sub_wh.location_id, all_products[1].product_id, Decimal("50.00"), "COMPLETED", 4),
            (apex_wh.location_id, deccan_wh.location_id, all_products[2].product_id, Decimal("150.00"), "IN_TRANSIT", 2),
            (deccan_wh.location_id, apex_wh.location_id, all_products[3].product_id, Decimal("80.00"), "IN_TRANSIT", 1),
            (apex_wh.location_id, sub_wh.location_id, all_products[4].product_id, Decimal("60.00"), "PENDING", 0),
            (deccan_wh.location_id, sub_wh.location_id, all_products[5].product_id, Decimal("40.00"), "PENDING", 0),
        ]

        for src, dst, pid, qty, status, days_ago in transfer_specs:
            t = StockTransfer(
                source_location_id=src,
                destination_location_id=dst,
                product_id=pid,
                quantity=qty,
                status=status,
                transfer_date=now - timedelta(days=days_ago),
            )
            self.db.add(t)
            self.stats["stock_transfers"]["created"] += 1

        self.db.commit()
        print(f"Total Stock Transfers in DB: {self.db.query(StockTransfer).count()}")

    # ---------------------------------------------------------
    # 10. Alerts (15 alerts across locations)
    # ---------------------------------------------------------
    def seed_alerts(self):
        print("\n--- 10. Seeding System Alerts ---")
        shops = [l for l in self.locations_map.values() if l.location_type == "SHOP"]
        apex_wh = self.locations_map["Apex Central Logistics Hub"]
        all_products = list(self.products_map.values())
        admin_user = self.users_map["admin@demo.com"]
        now = datetime.now(timezone.utc)

        existing_alerts = self.db.query(Alert).count()
        if existing_alerts >= 15:
            print(f"  [SKIPPED] Already have {existing_alerts} alerts.")
            return

        alert_specs = [
            (shops[0].location_id, all_products[1].product_id, "LOW_STOCK", "Organic Toor Dal 1kg is below reorder threshold (12 units remaining, threshold 30).", "UNREAD"),
            (shops[0].location_id, all_products[2].product_id, "OUT_OF_STOCK", "Pure Refined Sunflower Oil 1L reached zero available stock.", "UNREAD"),
            (shops[1].location_id, all_products[3].product_id, "LOW_STOCK", "Refined White Sugar 1kg stock low (18 units, threshold 50).", "UNREAD"),
            (shops[1].location_id, all_products[4].product_id, "STOCKOUT_RISK", "Atta 10kg approaching stockout based on 14-day velocity.", "UNREAD"),
            (shops[2].location_id, all_products[0].product_id, "SLOW_MOVING", "Sona Masoori Rice turnover is below 0.5 units/day over last 30 days.", "READ"),
            (shops[2].location_id, all_products[6].product_id, "LOW_STOCK", "Moong Dal 1kg approaching reorder level.", "UNREAD"),
            (apex_wh.location_id, all_products[0].product_id, "OVERSTOCK", "Apex Central holding > 2,000 units of rice exceeding safety maximum.", "READ"),
            (apex_wh.location_id, None, "TASK_OVERDUE", "Picking Task TSK-DEMO-2001 is past due by 4 hours.", "UNREAD"),
            (shops[3].location_id, all_products[7].product_id, "LOW_STOCK", "Urad Dal stock below threshold.", "UNREAD"),
            (shops[3].location_id, None, "ORDER_PENDING", "Replenishment order has been pending warehouse confirmation > 24 hours.", "READ"),
            (shops[4].location_id, all_products[8].product_id, "LOW_STOCK", "Chana Dal 1kg requires immediate replenishment.", "UNREAD"),
            (shops[4].location_id, all_products[9].product_id, "OUT_OF_STOCK", "Masoor Dal 1kg is completely out of stock.", "UNREAD"),
            (apex_wh.location_id, None, "DISPATCH_DELAYED", "Courier truck delayed for dispatch DSP-DEMO-1002.", "UNREAD"),
            (shops[0].location_id, all_products[10].product_id, "STOCKOUT_RISK", "Kashmiri Rajma demand surged 40% this week.", "UNREAD"),
            (shops[1].location_id, all_products[11].product_id, "DEAD_STOCK", "Zero sales in 30 days for Green Tea 25 Bags with 40 units in store.", "READ"),
        ]

        for loc_id, prod_id, a_type, msg, stat in alert_specs:
            a = Alert(
                location_id=loc_id,
                product_id=prod_id,
                alert_type=a_type,
                message=msg,
                status=stat,
                user_id=admin_user.user_id,
                created_at=now - timedelta(hours=len(alert_specs)),
            )
            self.db.add(a)
            self.stats["alerts"]["created"] += 1

        self.db.commit()
        print(f"Total Alerts in DB: {self.db.query(Alert).count()}")

    # ---------------------------------------------------------
    # 11. Demand Forecasts via ForecastService
    # ---------------------------------------------------------
    def seed_forecasts(self):
        print("\n--- 11. Generating Demand Forecasts via ForecastService ---")
        shops = [l for l in self.locations_map.values() if l.location_type == "SHOP"]
        admin_user = self.users_map["admin@demo.com"]
        all_products = list(self.products_map.values())
        forecast_service = ForecastService(self.db)
        today = date.today()
        next_month = today.replace(day=1)

        forecast_plans = [
            (shops[0].location_id, all_products[0].product_id, "AUTO"),
            (shops[0].location_id, all_products[1].product_id, "EMA"),
            (shops[0].location_id, all_products[2].product_id, "WMA"),
            (shops[1].location_id, all_products[0].product_id, "AUTO"),
            (shops[1].location_id, all_products[3].product_id, "SMA"),
            (shops[2].location_id, all_products[1].product_id, "AUTO"),
            (shops[2].location_id, all_products[4].product_id, "EMA"),
            (shops[3].location_id, all_products[0].product_id, "AUTO"),
            (shops[3].location_id, all_products[2].product_id, "WMA"),
            (shops[4].location_id, all_products[0].product_id, "AUTO"),
        ]

        for s_id, p_id, model in forecast_plans:
            try:
                req = ForecastGenerateRequest(
                    shop_id=s_id,
                    product_id=p_id,
                    forecast_period=next_month,
                    model_preference=model,
                    history_days=30,
                    alpha=0.3,
                )
                res = forecast_service.generate_forecast(req, actor=admin_user)
                self.stats["forecasts"]["created"] += 1
                print(f"  [GENERATED] Forecast for Shop {s_id}, Prod {p_id} using {res.model_used}: Monthly={res.forecasted_demand} units (Status={res.stock_health_status})")
            except Exception as exc:
                print(f"  [ERROR] Generating forecast for Shop {s_id}, Prod {p_id}: {exc}")
                self.stats["forecasts"]["failed"] += 1

        self.db.commit()
        print(f"Total Forecasts in DB: {self.db.query(Forecast).count()}")

        # Also write milestone to MongoDB audit
        try:
            AuditLogService.log_event(
                event_type="DEMO_SEEDING_COMPLETED",
                actor_id=admin_user.user_id,
                actor_role=admin_user.role,
                entity_type="SYSTEM",
                entity_id=1,
                location_id=None,
                details={"status": "success", "message": "Comprehensive demo dataset seeded successfully"},
            )
            print("  [AUDIT] Logged DEMO_SEEDING_COMPLETED to MongoDB.")
        except Exception as e:
            print(f"  [AUDIT WARNING] Could not log to MongoDB: {e}")


def main():
    settings = get_settings()
    if settings.is_production:
        print("ERROR: Comprehensive demo seeding is strictly prohibited in production.", file=sys.stderr)
        return 1

    print("==================================================")
    print("  STOCKSENSE COMPREHENSIVE DEMO SEEDER")
    print(f"  Environment: {settings.APP_ENV}")
    print("==================================================")

    with SessionLocal() as db:
        seeder = DemoSeeder(db)
        seeder.run()

        print("\n==================================================")
        print("  SEEDING SUMMARY BY TABLE")
        print("==================================================")
        for table, st in seeder.stats.items():
            print(f"  - {table:20s}: Created={st['created']:3d} | Skipped={st['skipped']:3d} | Failed={st['failed']:3d}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
