# FoodSafe — Restaurant Management & Review Analytics

FoodSafe is a restaurant operations dashboard prototype combining order processing, billing, menu visibility, ingredient inventory, supplier records, customer reviews, food-safety reference links and operational reports.

- **Live demo:** https://foodsafe-restaurant.hatchable.site
- **Demo restaurant:** Saffron & Stone, Bengaluru, Karnataka

## Features

- Dashboard KPIs for sales, orders, average ratings and low-stock alerts.
- Order creation with customer validation, menu availability checks and ingredient-stock checks.
- Bill preview and order totals with a fixed 5% demonstration tax calculation.
- Order status workflow: placed, preparing, ready, completed and cancelled.
- Ingredient inventory, reorder thresholds, supplier details and manual restocking.
- Customer review capture, rating distribution and keyword-frequency summaries.
- Restaurant-wise sales reporting and CSV exports for orders and reviews.
- Curated official food-safety links to FSSAI and WHO.

## Technology

| Layer | Technologies |
|---|---|
| Frontend | HTML5, CSS3, vanilla browser JavaScript |
| Backend | JavaScript serverless API running on Hatchable |
| Database | Hatchable-managed PostgreSQL |
| Data access | SQL through Hatchable's `db` SDK |
| Review analytics | Python 3, pandas, NumPy, regular expressions |
| Exports | Browser-generated CSV |

The dashboard does not use React, Flask, Django, Express or an ORM. Python is used only by the separate CSV analytics script.

## Architecture

```text
Browser — public/index.html
   | HTTP
   v
Hatchable API — api/system.js
   | SQL via Hatchable db SDK
   v
Hatchable-managed PostgreSQL
   ^
   | CSV export/import (separate workflow)
public/analytics.py — pandas + NumPy
```

The PostgreSQL schema is defined in `migrations/001_schema.sql`; sample records are in `seed.sql`. The live database itself is managed by Hatchable and is not included in this repository. SQL files are schema/seed scripts, not a database dump or credentials.

## Repository layout

```text
.
├── api/
│   └── system.js              # GET dashboard data and POST operations
├── migrations/
│   └── 001_schema.sql         # PostgreSQL tables, constraints and indexes
├── public/
│   ├── index.html             # Responsive restaurant dashboard
│   └── analytics.py           # Standalone review CSV analysis
├── seed.sql                   # Fictional sample restaurant data
├── requirements.txt           # Python analytics dependencies
├── .gitignore
└── README.md
```

## Database design

| Table | Responsibility |
|---|---|
| `restaurants` | Restaurant profile and contact data |
| `customers` | Customer name, unique email and phone |
| `suppliers` | Supplier contact information |
| `ingredients` | Stock quantities, units, reorder levels and supplier |
| `menu_items` | Menu item details, price and availability |
| `menu_ingredients` | Recipe quantities linking menu items to ingredients |
| `orders` | Order header, status and bill totals |
| `order_items` | Item snapshots, quantities and line totals |
| `reviews` | Customer rating and written feedback |
| `food_safety_resources` | Curated external safety references |

UUID primary keys and foreign keys connect records. Check constraints protect non-negative inventory/prices and ratings from 1 to 5. Indexes support order, review and inventory lookups.

### Entity relationship overview

```text
restaurants ──< menu_items ──< menu_ingredients >── ingredients >── suppliers
     |
     ├──< orders >── customers
     |       └──< order_items >── menu_items
     └──< reviews >── customers
```

## Backend API

The Hatchable API is implemented in `api/system.js`.

| Method | Payload action | Purpose |
|---|---|---|
| GET | — | Returns restaurant, menu, inventory, order, review, supplier, resource, customer and sales data |
| POST | `order` | Validates and creates an order, calculates totals and deducts recipe ingredients |
| POST | `review` | Validates and stores a rating and review |
| POST | `restock` | Adds stock to an ingredient |
| POST | `status` | Changes an order status |

Example order payload:

```json
{
  "action": "order",
  "customer_name": "Aarav Mehta",
  "email": "aarav@example.com",
  "phone": "9876543210",
  "restaurant_id": "<restaurant-uuid>",
  "items": [
    { "menu_item_id": "<menu-item-uuid>", "quantity": 2 }
  ]
}
```

The prototype validates customer name/email/Indian mobile format, item quantities (1–20), menu availability and available recipe stock. Review ratings must be 1–5 with at least 8 characters of feedback. Restock quantities must be positive and no greater than 10,000.

## Run the review analytics script

Requires Python 3.9+.

```bash
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows PowerShell
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python public/analytics.py path/to/reviews.csv
```

The CSV must include `rating` and `review`. Optional `restaurant` and `date` columns enable restaurant-wise summaries and weekly average-rating trends. The script reports review count, mean, median, standard deviation, positive share (4–5 stars), rating distribution and counts for a configurable keyword list.

The dashboard review export contains compatible `date`, `restaurant`, `customer`, `rating` and `review` columns.

## Run/deploy the web application

The deployed application depends on Hatchable's hosting/runtime and managed PostgreSQL; opening `public/index.html` directly from disk will not provide its API or database.

For a separate deployment:
1. Create a Hatchable project with a PostgreSQL database.
2. Add the repository files, preserving their paths.
3. Apply `migrations/001_schema.sql` using the platform migration workflow.
4. Run `seed.sql` only against a fresh demo database.
5. Deploy the API and frontend, then verify the dashboard loads.

See the current [Hatchable site](https://hatchable.com/) for platform setup guidance.

## Food-safety scope

The Food Safety area links to official references:
- [Food Safety and Standards Authority of India (FSSAI)](https://www.fssai.gov.in/)
- [World Health Organization — Food Safety](https://www.who.int/health-topics/food-safety)

The prototype does **not** automatically scrape or extract live content from these websites. Follow the source websites for current regulations and guidance.

## Known limitations — read before production use

This is a learning/demo prototype, not a production point-of-sale or compliance system.

- The API currently declares public access. Add authentication, authorization and role-based access before handling real business/customer data.
- Order creation uses multiple database statements without an explicit transaction or concurrency-safe stock lock. Concurrent orders can oversell stock; production use needs transaction-safe inventory reservation.
- Cancelling an order changes its status but does not restore inventory or issue a refund.
- The 5% tax is a fixed demonstration value, not configurable or a statement of applicable tax law.
- Review analysis uses simple keyword counts, not machine-learning sentiment analysis.
- The safety checklist is a frontend checklist, not a certified inspection or compliance record.
- Seed data and example contacts are fictional.

Before production, add secure access control, rate limiting, audit logs, transaction handling, backups, privacy/retention controls, automated tests and legally reviewed billing rules. Store secrets in the hosting provider's secret manager; never commit credentials or customer exports.

## License

No license is currently included. Unless a license is added, standard copyright applies and reuse/redistribution rights are not automatically granted.
