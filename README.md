<div align="center">

# 🌍 adonis-geo-search

### High-performance geospatial search package for AdonisJS

[![npm version](https://img.shields.io/badge/npm-v1.0.0-CB3837?style=for-the-badge&logo=npm&logoColor=white)](https://www.npmjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-100%25-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![AdonisJS](https://img.shields.io/badge/AdonisJS-v6+-5A45FF?style=for-the-badge&logo=adonisjs&logoColor=white)](https://adonisjs.com/)
[![MySQL](https://img.shields.io/badge/MySQL-Compatible-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![License](https://img.shields.io/badge/License-ISC-green?style=for-the-badge)](./LICENSE)

</div>

---

## 📌 Overview

**adonis-geo-search** is a custom-built AdonisJS package that provides **radius-based geospatial search** using optimized raw SQL queries with the **Haversine formula**. It integrates seamlessly with **Lucid ORM** and **MySQL**, enabling you to find records within a specified distance from a geographic coordinate — with zero external geospatial dependencies.

Built and used in production in the [Property Rental System](https://github.com/MeetOza28/property-rental) project.

---

## 🚀 Why This Package?

AdonisJS + Lucid ORM don't natively support geospatial radius queries. Common workarounds either:
- Require PostGIS (PostgreSQL-only)
- Rely on heavy third-party libraries
- Don't integrate cleanly with Lucid query builders

This package fills that gap with a **lightweight, MySQL-compatible, Lucid-friendly** approach using optimized raw SQL and database indexing strategies.

---

## 🧱 Tech Stack & Peer Dependencies

| Dependency | Version |
|---|---|
| `@adonisjs/core` | `^6.0.0` |
| `@adonisjs/lucid` | `^21.0.0` |
| `mysql2` | `^3.20.0` |
| `luxon` | `^3.7.2` |

---

## ✨ Features

- 📍 **Radius-based search** using the Haversine formula
- ⚡ **Optimized raw SQL** queries for high performance
- 🗃️ **MySQL-compatible** — no PostGIS or spatial extensions needed
- 🔗 **Lucid ORM integration** — works naturally with your existing models
- 📦 **Database indexing guide** — includes recommended indexes for large datasets
- 🧪 **SQL test file** included for validating queries directly
- 🔷 Full **TypeScript** support with exported types
- 📐 ESM module format

---

## 📦 Installation

### Option 1: Install from local `.tgz`

```bash
npm install ./path/to/adonis-geo-search-1-1.0.0.tgz
```

### Option 2: Install directly from GitHub

```bash
npm install github:MeetOza28/adonis-geo-search
```

---

## 🔧 Setup

### 1. Register the package

The package auto-registers with AdonisJS's service container. No manual provider registration needed.

### 2. Add lat/lng columns to your table

Make sure your target table has `latitude` and `longitude` columns:

```ts
// In your migration
table.decimal('latitude', 10, 7).nullable()
table.decimal('longitude', 10, 7).nullable()
```

### 3. Add recommended database indexes

For best performance on large datasets, apply the recommended indexes from `database_indexes.sql`:

```sql
-- Example from database_indexes.sql
CREATE INDEX idx_properties_lat_lng ON properties (latitude, longitude);
```

---

## 📖 Usage

```ts
import { GeoSearch } from 'adonis-geo-search-1'

// Find all records within 5km of a coordinate
const results = await GeoSearch.withinRadius({
  latitude: 23.0225,      // center point lat
  longitude: 72.5714,     // center point lng
  radiusKm: 5,            // search radius in km
  table: 'properties',    // target table name
  db: db,                 // AdonisJS Database instance
})
```

### With Lucid Model

```ts
import Property from '#models/property'
import { GeoSearch } from 'adonis-geo-search-1'

const nearbyProperties = await GeoSearch.withinRadius({
  latitude: 23.0225,
  longitude: 72.5714,
  radiusKm: 10,
  table: 'properties',
  db: db,
})

// Use the returned IDs with your Lucid model
const properties = await Property.query()
  .whereIn('id', nearbyProperties.map(r => r.id))
  .where('is_active', true)
```

---

## 🗂️ Package Structure

```
adonis-geo-search/
├── src/
│   └── index.ts            # Main package entry & GeoSearch class
├── build/
│   ├── index.js            # Compiled JS (ESM)
│   └── index.d.ts          # TypeScript declarations
├── SQL_ROUTE_TESTS.sql     # Test queries for validation
├── database_indexes.sql    # Recommended MySQL indexes
├── adonis-geo-search-1-1.0.0.tgz   # Packaged release
├── tsconfig.json
└── package.json
```

---

## 🧮 How It Works (Haversine Formula)

The package uses the **Haversine formula** to calculate the great-circle distance between two points on a sphere:

```sql
SELECT *,
  (6371 * ACOS(
    COS(RADIANS(:lat)) * COS(RADIANS(latitude)) *
    COS(RADIANS(longitude) - RADIANS(:lng)) +
    SIN(RADIANS(:lat)) * SIN(RADIANS(latitude))
  )) AS distance_km
FROM properties
HAVING distance_km <= :radiusKm
ORDER BY distance_km ASC
```

**6371** is Earth's mean radius in kilometers.

---

## ⚡ Performance Tips

1. **Index your lat/lng columns** — see `database_indexes.sql`
2. **Pre-filter with a bounding box** before the Haversine calculation to reduce rows scanned
3. **Limit result sets** — always add a `LIMIT` for production queries
4. For very large datasets, consider a spatial column type (`POINT`) with MySQL spatial indexes

---

## 🔬 Testing Queries

Use the included `SQL_ROUTE_TESTS.sql` to validate geo queries directly in your MySQL client before integrating.

---

## 📋 Changelog

### v1.0.0
- Initial release
- Haversine-based radius search
- MySQL + Lucid ORM integration
- TypeScript + ESM support
- Database indexing recommendations

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to open an issue or submit a pull request.

---

## 👤 Author

**Meet Oza**
- GitHub: [@MeetOza28](https://github.com/MeetOza28)
- LinkedIn: [meetoza28](https://linkedin.com/in/meetoza28)
- Email: meetoza28@gmail.com

---

## 📄 License

This project is licensed under the **ISC License**.

---

<div align="center">

⭐ If this package saved you time, please star the repo!

*Built for the AdonisJS community*

</div>
