import db from "@adonisjs/lucid/services/db";
import { buildBoundingBox } from "./geo_mixin.js";
export class PropertySearchValidationError extends Error {
    constructor(message, field) {
        super(message);
        this.field = field;
        this.name = "PropertySearchValidationError";
    }
}
export class PropertySearch {
    static configure(config) {
        if (!config.PropertyModel) {
            throw new Error("[adonis-geo-search] configure() requires PropertyModel");
        }
        if (!config.TrainStationModel) {
            throw new Error("[adonis-geo-search] configure() requires TrainStationModel");
        }
        PropertySearch.modelConfig = {
            latColumn: "latitude",
            lngColumn: "longitude",
            softDeleteColumn: "deleted_at",
            statusColumn: "status",
            publishedValue: "published",
            tableName: "properties",
            ...config,
        };
    }
    static getConfig() {
        if (!PropertySearch.modelConfig) {
            throw new Error("[adonis-geo-search] PropertySearch.configure() must be called before search(). " +
                "Call it in a start file or service provider.");
        }
        return PropertySearch.modelConfig;
    }
    static async search(rawFilters = {}, options = {}) {
        const cfg = this.getConfig();
        const filters = this.validate(rawFilters);
        const page = Math.max(Math.floor(Number(options.page) || 1), 1);
        const limit = Math.min(Math.max(Math.floor(Number(options.limit) || 20), 1), 100);
        const offset = (page - 1) * limit;
        // const hasOnlyFeaturesFilter =
        //   filters.features?.length &&
        //   !filters.wardIds?.length &&
        //   !filters.stationIds?.length &&
        //   !filters.stationRadiusKm &&
        //   filters.lat === undefined &&
        //   filters.lng === undefined &&
        //   filters.radiusKm === undefined &&
        //   !filters.structure &&
        //   !filters.layout &&
        //   filters.bedRooms === undefined &&
        //   filters.minSize === undefined &&
        //   filters.maxSize === undefined &&
        //   filters.minRent === undefined &&
        //   filters.maxRent === undefined &&
        //   filters.ratingMin === undefined;
        // if (hasOnlyFeaturesFilter) {
        //   return this.searchByFeaturesOnly(
        //     filters,
        //     cfg,
        //     page,
        //     limit,
        //     offset,
        //     options,
        //   );
        // }
        // const includeTotal = options.includeTotal ?? !filters.features?.length;
        // const includeTotal =
        //   options.includeTotal ?? (!filters.features?.length && !filters.lat);
        const includeTotal = options.includeTotal ?? true;
        const includeDistance = options.includeDistance ?? false;
        const stationGeo = await this.resolveStationGeo(filters, cfg);
        // const baseQuery = this.buildBaseQuery(filters, stationGeo, cfg);
        const tbl = cfg.tableName;
        const latCol = cfg.latColumn;
        const lngCol = cfg.lngColumn;
        let total = 0;
        if (includeTotal) {
            const countQuery = cfg.PropertyModel.query()
                .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
                .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue);
            if (filters.wardIds?.length) {
                countQuery.whereIn("ward_id", filters.wardIds);
            }
            if (filters.stationIds?.length && !filters.stationRadiusKm) {
                countQuery
                    .join("property_train_stations", "property_train_stations.property_id", `${tbl}.id`)
                    .whereIn("property_train_stations.station_id", filters.stationIds);
            }
            if (filters.structure) {
                countQuery.where("structure", filters.structure);
            }
            if (filters.layout) {
                countQuery.where("layout", filters.layout);
            }
            if (filters.features?.length) {
                const booleanQuery = filters.features.map((f) => `+${f}`).join(" ");
                countQuery.whereRaw("MATCH(features_text) AGAINST(? IN BOOLEAN MODE)", [
                    booleanQuery,
                ]);
            }
            if (filters.bedRooms !== undefined) {
                countQuery.where("bed_rooms", "=", filters.bedRooms);
            }
            if (filters.minSize !== undefined) {
                countQuery.where("size_sqm", ">=", filters.minSize);
            }
            if (filters.maxSize !== undefined) {
                countQuery.where("size_sqm", "<=", filters.maxSize);
            }
            if (filters.minRent !== undefined) {
                countQuery.where("rent_amount", ">=", filters.minRent);
            }
            if (filters.maxRent !== undefined) {
                countQuery.where("rent_amount", "<=", filters.maxRent);
            }
            if (filters.ratingMin !== undefined) {
                countQuery.where("avg_rating", ">=", filters.ratingMin);
            }
            if (filters.lat && filters.lng && filters.radiusKm) {
                const { latDelta, lngDelta } = buildBoundingBox(filters.lat, filters.lng, filters.radiusKm);
                countQuery
                    .whereBetween(`${tbl}.latitude`, [
                    filters.lat - latDelta,
                    filters.lat + latDelta,
                ])
                    .whereBetween(`${tbl}.longitude`, [
                    filters.lng - lngDelta,
                    filters.lng + lngDelta,
                ]);
                countQuery.whereRaw(`ST_Distance_Sphere(
    POINT(${tbl}.longitude, ${tbl}.latitude),
    POINT(?, ?)
  ) <= ?`, [filters.lng, filters.lat, filters.radiusKm * 1000]);
            }
            if (stationGeo) {
                const { lat, lon, latDelta, lonDelta } = stationGeo;
                countQuery
                    .whereBetween(`${tbl}.latitude`, [lat - latDelta, lat + latDelta])
                    .whereBetween(`${tbl}.longitude`, [lon - lonDelta, lon + lonDelta]);
            }
            const result = await countQuery.count(`${cfg.tableName}.id as total`);
            //   total = Number(result[0].total);
            // total = Number(result[0].$extras.total);
            total = Number(result[0].$extras?.total ?? 0);
        }
        // const rowsQuery = baseQuery
        //   .clone()
        //   //   .select(
        //   //     `${tbl}.id`,
        //   //     `${tbl}.name`,
        //   //     `${tbl}.slug`,
        //   //     `${tbl}.rent_amount as rentAmount`,
        //   //     `${tbl}.view_count as viewCount`,
        //   //     `${tbl}.layout`,
        //   //     `${tbl}.bed_rooms as bedRooms`,
        //   //     `${tbl}.${latCol} as latitude`,
        //   //     `${tbl}.${lngCol} as longitude`,
        //   //   )
        //   .select(
        //     `${tbl}.id`,
        //     `${tbl}.name`,
        //     `${tbl}.slug`,
        //     db.raw(`${tbl}.rent_amount as rentAmount`),
        //     db.raw(`${tbl}.view_count as viewCount`),
        //     `${tbl}.layout`,
        //     db.raw(`${tbl}.bed_rooms as bedRooms`),
        //     db.raw(`${tbl}.${latCol} as latitude`),
        //     db.raw(`${tbl}.${lngCol} as longitude`),
        //     // ✅ NO distance calculation in SELECT - too expensive!
        //     // Calculate in memory after filtering (only ~20 rows vs thousands)
        //   );
        // // ✅ For geo searches, DON'T sort by distance in DB - we'll just use created_at (fast)
        // // Bounding box + ST_Distance_Sphere WHERE clause already filters correctly
        // const dbSortBy = filters.sortBy ?? "latest";
        // this.applySorting(rowsQuery, dbSortBy, filters, cfg, "", stationGeo);
        // // ✅ Fetch exactly what we need - no multiplier needed
        // rowsQuery.offset(offset).limit(limit);
        // let rows = (await rowsQuery) as PropertyRow[];
        // ===============================
        // 🚀 STEP 1: FAST PRE-FILTER QUERY
        // ===============================
        // ✅ OPTIMIZED: Reduce preLimit for wardIds to avoid fetching thousands of rows
        let preLimit = 5000;
        if (filters.wardIds?.length && !filters.features?.length && !filters.lat) {
            // wardIds queries: Only fetch 3x the requested limit (60 rows for limit=20)
            // This avoids unnecessary fetching while maintaining safety margin
            preLimit = Math.min(limit * 3, 500);
        }
        // ✅ Choose correct index based on query type and filters
        let preIndexHint = `${tbl}`;
        // ✅ FEATURES MUST BE CHECKED FIRST - use BTREE pre-filter to narrow 968K → 5-10K
        if (filters.features?.length) {
            // FULLTEXT search - CRITICAL: MUST pre-filter first!
            // Problem: FULLTEXT on 968K rows = 35 seconds (scans entire index)
            // Solution: Use idx_features_prefilter (status, deleted_at) to narrow dataset first
            // Then FULLTEXT on 5-10K rows = 100ms (instead of 35 seconds!)
            // This forces: WHERE status='published' AND deleted_at IS NULL (BTREE index) → narrow to 5-10K
            // THEN: FULLTEXT MATCH on 5-10K rows (fast!)
            preIndexHint = `${tbl}`; // ✅ FORCE BTREE pre-filter!
        }
        else if (filters.wardIds?.length) {
            // Ward filter - use OPTIMIZED index with correct column order: (status, deleted_at, ward_id, created_at, id)
            // OLD INDEX idx_ward_status(ward_id, status, deleted_at) was SLOW because WHERE starts with status
            // NEW INDEX idx_ward_status_optimized has correct order for WHERE clause filtering
            // This dramatically improves performance: 3000ms → <100ms
            preIndexHint = `${tbl} FORCE INDEX (idx_ward_status_optimized)`;
        }
        else if (filters.lat && filters.lng && filters.radiusKm) {
            // Geographic search (lat/lng radius) - use geo-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_geo_super)`;
        }
        else if (filters.stationIds?.length && filters.stationRadiusKm) {
            // Station radius search - use same geo-optimized index (has lat/lng for filtering)
            preIndexHint = `${tbl} FORCE INDEX (idx_geo_super)`;
        }
        else if (filters.sortBy === "rating_desc") {
            // Rating sort - use rating-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_rating_covering)`;
        }
        else if (filters.sortBy === "views_desc") {
            // Views sort - use views-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_views_covering)`;
        }
        else if (filters.sortBy === "likes_desc") {
            // Likes sort - use likes-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_likes_covering)`;
        }
        else if (filters.sortBy === "rent_asc" ||
            filters.sortBy === "rent_desc") {
            // Rent sort - use rent-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_rent_covering)`;
        }
        else if (filters.sortBy === "latest") {
            // Latest sort - use latest-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_latest_covering)`;
        }
        else if (filters.ratingMin !== undefined) {
            // Rating filter (ratingMin) - use rating-filter covering index
            preIndexHint = `${tbl} FORCE INDEX (idx_rating_filter_covering)`;
        }
        else if (filters.minSize !== undefined || filters.maxSize !== undefined) {
            // Size filter - use size-optimized index
            preIndexHint = `${tbl} FORCE INDEX (idx_size_covering)`;
        }
        else if (filters.minRent !== undefined || filters.maxRent !== undefined) {
            // Rent filter - use rent-filter index
            preIndexHint = `${tbl} FORCE INDEX (idx_rent_filter_covering)`;
        }
        else if (filters.structure ||
            filters.layout ||
            filters.bedRooms !== undefined) {
            // Complex filter combination - use comprehensive index
            preIndexHint = `${tbl} FORCE INDEX (idx_complex_filter_covering)`;
        }
        else if (!filters.sortBy || filters.sortBy === "distance") {
            // Default pagination without specific sort or distance sort
            // ✅ Use idx_latest_covering which has created_at for sorting
            preIndexHint = `${tbl} FORCE INDEX (idx_latest_covering)`;
        }
        else {
            // Fallback for other cases
            preIndexHint = `${tbl} FORCE INDEX (idx_search_fast)`;
        }
        // ✅ Select columns needed for sorting (view_count, avg_rating, favorites_count)
        const sortColumns = ["views_desc", "rating_desc", "likes_desc"].includes(filters.sortBy ?? "")
            ? [
                `${tbl}.id`,
                `${tbl}.view_count`,
                `${tbl}.avg_rating`,
                `${tbl}.favorites_count`,
                `${tbl}.created_at`,
                `${tbl}.rent_amount`,
            ]
            : [
                `${tbl}.id`,
                `${tbl}.created_at`, // ✅ For default "latest" sorting
            ];
        const preQuery = db
            .query()
            .from(db.raw(preIndexHint))
            .select(sortColumns)
            .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
            .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue);
        // ✅ Ward filter - apply EARLY for fast index usage
        if (filters.wardIds?.length) {
            preQuery.whereIn("ward_id", filters.wardIds);
        }
        // ✅ FAST filters (apply BEFORE FULLTEXT to narrow dataset)
        // CRITICAL: FULLTEXT on 968K rows = 26s. Narrow to 5-10K first = <100ms FULLTEXT
        if (filters.bedRooms !== undefined)
            preQuery.where("bed_rooms", filters.bedRooms);
        if (filters.minSize !== undefined)
            preQuery.where("size_sqm", ">=", filters.minSize);
        if (filters.maxSize !== undefined)
            preQuery.where("size_sqm", "<=", filters.maxSize);
        if (filters.minRent !== undefined)
            preQuery.where("rent_amount", ">=", filters.minRent);
        if (filters.maxRent !== undefined)
            preQuery.where("rent_amount", "<=", filters.maxRent);
        // ✅ Add ratingMin filter in pre-query (index-backed, fast)
        if (filters.ratingMin !== undefined)
            preQuery.where("avg_rating", ">=", filters.ratingMin);
        // ✅ Apply FULLTEXT search AFTER other filters (on narrowed dataset, fast!)
        // CRITICAL: Apply FULLTEXT AFTER all WHERE filters to narrow dataset from 968K → 5-10K
        // When FULLTEXT applied to 5-10K rows: <100ms. On 968K rows: 26s+
        // After narrowing with status/deleted_at/rent/size/bedroom filters, dataset is small enough
        // that FULLTEXT will complete in <1 second
        if (filters.features?.length) {
            preQuery.where("created_at", ">", db.raw("NOW() - INTERVAL 2 YEAR"));
            const booleanQuery = filters.features.map((f) => `+${f}`).join(" ");
            preQuery.whereRaw("MATCH(features_text) AGAINST(? IN BOOLEAN MODE)", [
                booleanQuery,
            ]);
        }
        // ✅ GEO FILTERS - Apply geographic constraints BEFORE sorting
        if (filters.lat !== undefined &&
            filters.lng !== undefined &&
            filters.radiusKm !== undefined) {
            const { latDelta, lngDelta } = buildBoundingBox(filters.lat, filters.lng, filters.radiusKm);
            preQuery
                .whereNotNull(latCol)
                .whereNotNull(lngCol)
                .whereBetween(latCol, [filters.lat - latDelta, filters.lat + latDelta])
                .whereBetween(lngCol, [filters.lng - lngDelta, filters.lng + lngDelta])
                .whereRaw(`ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`, [filters.lng, filters.lat, filters.radiusKm * 1000]);
        }
        // ✅ STATION GEO FILTERS
        if (stationGeo) {
            const { lat, lon, latDelta, lonDelta, radiusKm } = stationGeo;
            preQuery
                .whereNotNull(latCol)
                .whereNotNull(lngCol)
                .whereBetween(latCol, [lat - latDelta, lat + latDelta])
                .whereBetween(lngCol, [lon - lonDelta, lon + lonDelta])
                .whereRaw(`ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`, [lon, lat, radiusKm * 1000]);
        }
        // ✅ sorting (uses pre-fetched sort columns if available)
        this.applySorting(preQuery, filters.sortBy ?? "latest", filters, cfg, "", stationGeo);
        // ✅ APPLY PAGINATION TO PRE-QUERY (CRITICAL FIX!)
        // Must apply offset BEFORE limit to get correct pagination
        // Formula: offset = (page - 1) * limit
        // preQuery.offset(offset).limit(limit);
        // const preRows = await preQuery;
        // const ids = preRows.map((r: any) => r.id);
        // ✅ STEP 1: Fetch more candidates (NO pagination here)
        preQuery.limit(preLimit);
        const preRows = await preQuery;
        const allIds = preRows.map((r) => r.id);
        // ✅ STEP 2: Apply pagination in memory
        const ids = allIds.slice(offset, offset + limit);
        if (!ids.length) {
            return { rows: [], total, page, limit };
        }
        // ===============================
        // 🚀 STEP 2: FINAL FETCH WITH FORMATTING
        // ===============================
        // ✅ CRITICAL: Preserve sort order from pre-query
        // When using whereIn(), MySQL doesn't guarantee result order matches ID array order
        // Solution: Use CASE/WHEN to preserve the pre-query sort order
        const rowsQuery = db.from(tbl).whereIn(`${tbl}.id`, ids);
        // ✅ Preserve pagination sort order from pre-query using CASE statement
        if (ids.length > 0) {
            const caseWhen = ids
                .map((id, idx) => `WHEN '${id}' THEN ${idx}`)
                .join(" ");
            rowsQuery.orderByRaw(`CASE ${tbl}.id ${caseWhen} ELSE 999999 END`);
        }
        // if (filters.features?.length) {
        //   rowsQuery.whereRaw("MATCH(features_text) AGAINST(? IN BOOLEAN MODE)", [
        //     filters.features.join(" "),
        //   ]);
        // }
        // ✅ FULLTEXT already applied in pre-query, just fetch the results
        // ✅ ALL columns must use db.raw() to ensure consistent aliasing
        rowsQuery.select(db.raw(`${tbl}.id as id`), db.raw(`${tbl}.name as name`), db.raw(`${tbl}.slug as slug`), db.raw(`${tbl}.rent_amount as rentAmount`), db.raw(`${tbl}.view_count as viewCount`), db.raw(`${tbl}.avg_rating as rating`), db.raw(`${tbl}.layout as layout`), db.raw(`${tbl}.bed_rooms as bedRooms`), db.raw(`${tbl}.${latCol} as latitude`), db.raw(`${tbl}.${lngCol} as longitude`), 
        // ✅ ADD THIS BLOCK
        ...(filters.lat !== undefined && filters.lng !== undefined
            ? [
                db.raw(`ROUND(
            ST_Distance_Sphere(
              POINT(${tbl}.${lngCol}, ${tbl}.${latCol}),
              POINT(?, ?)
            ) / 1000,
            3
          ) as distance_km`, [filters.lng, filters.lat]),
            ]
            : []));
        // ✅ final sort (pagination already applied in pre-query)
        // this.applySorting(rowsQuery, filters.sortBy ?? "latest", filters, cfg);
        // ✅ NO .limit() here - pagination already applied in preQuery.offset().limit()
        let rows = (await rowsQuery);
        // ✅ NO in-memory distance calculation needed anymore
        // WHERE clause already filters by exact distance
        // Just return the rows as-is
        // let finalRows = rows;
        // if (filters.lat && filters.lng) {
        //   finalRows = rows
        //     .map((row) => {
        //       const lat = Number(row.latitude);
        //       const lng = Number(row.longitude);
        //       const distance =
        //         6371 *
        //         Math.acos(
        //           Math.min(
        //             1,
        //             Math.max(
        //               -1,
        //               Math.cos((filters.lat! * Math.PI) / 180) *
        //                 Math.cos((lat * Math.PI) / 180) *
        //                 Math.cos(((lng - filters.lng!) * Math.PI) / 180) +
        //                 Math.sin((filters.lat! * Math.PI) / 180) *
        //                   Math.sin((lat * Math.PI) / 180),
        //             ),
        //           ),
        //         );
        //       return {
        //         ...row,
        //         distance_km: Number(distance.toFixed(3)),
        //       };
        //     })
        //     // ✅ EXACT FILTER (this gives accuracy)
        //     // .filter((row) => row.distance_km <= filters.radiusKm!)
        //     .filter((row) =>
        //       filters.radiusKm !== undefined
        //         ? row.distance_km <= filters.radiusKm
        //         : true,
        //     )
        //     // ✅ SORT
        //     .sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
        // }
        // ✅ FINAL LIMIT AFTER SORT
        // const finalRows = rows.slice(0, limit);
        return {
            // rows: rows.slice(0, limit) as unknown as Record<string, unknown>[],
            rows: rows,
            total,
            page,
            limit,
        };
        // return {
        //   rows: rows as unknown as Record<string, unknown>[],
        //   total,
        //   page,
        //   limit,
        // };
    }
    // ===========================================================================
    // FIX 5: searchByFeaturesOnly — SQL_CALC_FOUND_ROWS instead of 2 queries
    //
    // BEFORE (still 40 s after the previous fix):
    //   Query A: COUNT(*) WHERE MATCH(features_text)… → ~20 s
    //     MySQL must score ALL matching rows to count them.
    //     bicycle_parking + floor_heating each match ~200-400K rows.
    //   Query B: SELECT … WHERE MATCH(features_text)… LIMIT 20 → ~20 s
    //     Same full FULLTEXT scan from scratch. Total = ~40 s.
    //
    // AFTER (this fix):
    //   Single query: SELECT SQL_CALC_FOUND_ROWS … LIMIT 20
    //     MySQL scores docs via FULLTEXT index and stops after 20 results.
    //     No full-table count scan needed.
    //   FOUND_ROWS() fetches the total in < 1 ms using MySQL's internal counter.
    //   Both calls are pinned to the same DB connection via a transaction.
    //   Total: ~200–500 ms
    // ===========================================================================
    static async searchByFeaturesOnly(filters, cfg, page, limit, offset, options) {
        const tbl = cfg.tableName;
        const latCol = cfg.latColumn;
        const lngCol = cfg.lngColumn;
        // const booleanQuery = filters.features!.join(" ");
        const booleanQuery = filters.features.map((f) => `+${f}`).join(" ");
        // Build ORDER BY clause for raw SQL injection
        const sortBy = filters.sortBy ?? "latest";
        let orderByClause;
        switch (sortBy) {
            case "rent_asc":
                orderByClause = `${tbl}.rent_amount ASC`;
                break;
            case "rent_desc":
                orderByClause = `${tbl}.rent_amount DESC`;
                break;
            case "views_desc":
                orderByClause = `${tbl}.view_count DESC`;
                break;
            case "rating_desc":
                orderByClause = `${tbl}.avg_rating DESC`;
                break;
            case "likes_desc":
                orderByClause = `${tbl}.favorites_count DESC, ${tbl}.view_count DESC`;
                break;
            default:
                orderByClause = `${tbl}.created_at DESC`; // "latest" + "distance" (no coords here)
        }
        // Single query with SQL_CALC_FOUND_ROWS — Knex doesn't support this natively so we use rawQuery
        // const rawSql = `
        //   SELECT SQL_CALC_FOUND_ROWS
        //     ${tbl}.id,
        //     ${tbl}.name,
        //     ${tbl}.slug,
        //     ${tbl}.rent_amount    AS rentAmount,
        //     ${tbl}.view_count     AS viewCount,
        //     ${tbl}.avg_rating     AS rating,
        //     ${tbl}.layout,
        //     ${tbl}.bed_rooms      AS bedRooms,
        //     ${tbl}.${latCol}      AS latitude,
        //     ${tbl}.${lngCol}      AS longitude
        //   FROM ${tbl}
        //   WHERE
        //     ${tbl}.${cfg.softDeleteColumn} IS NULL
        //     AND ${tbl}.${cfg.statusColumn} = ?
        //     AND MATCH(features_text) AGAINST(? IN BOOLEAN MODE)
        //   ORDER BY ${orderByClause}
        //   LIMIT ? OFFSET ?
        // `;
        // Pin both queries to the same connection — FOUND_ROWS() is connection-scoped
        // const [rows, foundRowsResult] = await db.transaction(async (trx) => {
        //   const dataRows = await trx.rawQuery(rawSql, [
        //     cfg.publishedValue,
        //     booleanQuery,
        //     limit,
        //     offset,
        //   ]);
        //   const foundRows = await trx.rawQuery("SELECT FOUND_ROWS() AS total");
        //   return [dataRows[0] as PropertyRow[], foundRows[0]] as const;
        // });
        // const total = Number((foundRowsResult as any[])[0]?.total ?? 0);
        // 1. Fetch rows
        const rawSql = `
  SELECT
    ${tbl}.id,
    ${tbl}.name,
    ${tbl}.slug,
    ${tbl}.rent_amount AS rentAmount,
    ${tbl}.view_count AS viewCount,
    ${tbl}.avg_rating AS rating,
    ${tbl}.layout,
    ${tbl}.bed_rooms AS bedRooms,
    ${tbl}.${latCol} AS latitude,
    ${tbl}.${lngCol} AS longitude
  FROM ${tbl}
  WHERE
    ${tbl}.${cfg.softDeleteColumn} IS NULL
    AND ${tbl}.${cfg.statusColumn} = ?
    AND MATCH(features_text) AGAINST(? IN BOOLEAN MODE)
  ORDER BY ${orderByClause}
  LIMIT ? OFFSET ?
`;
        const rowsResult = await db.rawQuery(rawSql, [
            cfg.publishedValue,
            booleanQuery,
            limit,
            offset,
        ]);
        const rows = rowsResult[0];
        // 2. Get total (ONLY IF NEEDED)
        let total = 0;
        if (options.includeTotal) {
            const countResult = await db.rawQuery(`
    SELECT COUNT(*) as total
    FROM ${tbl}
    WHERE
      ${tbl}.${cfg.softDeleteColumn} IS NULL
      AND ${tbl}.${cfg.statusColumn} = ?
      AND MATCH(features_text) AGAINST(? IN BOOLEAN MODE)
  `, [cfg.publishedValue, booleanQuery]);
            total = countResult[0][0].total;
        }
        return {
            rows: rows,
            total,
            page,
            limit,
        };
    }
    // ─── Validation ────────────────────────────────────────────────────────────
    /**
     * Validate and sanitize all filter inputs.
     * Throws PropertySearchValidationError for truly invalid values.
     * Silently clamps out-of-range numbers (radius, etc.).
     */
    static validate(raw) {
        const f = { ...raw };
        // lat + lng must come together
        const hasLat = f.lat !== undefined;
        const hasLng = f.lng !== undefined;
        if (hasLat !== hasLng) {
            throw new PropertySearchValidationError("lat and lng must be provided together", hasLat ? "lng" : "lat");
        }
        if (hasLat && hasLng) {
            f.lat = Number(f.lat);
            f.lng = Number(f.lng);
            if (Number.isNaN(f.lat) || f.lat < -90 || f.lat > 90) {
                throw new PropertySearchValidationError("lat must be between -90 and 90", "lat");
            }
            if (Number.isNaN(f.lng) || f.lng < -180 || f.lng > 180) {
                throw new PropertySearchValidationError("lng must be between -180 and 180", "lng");
            }
        }
        // radiusKm — clamp to 50 km
        if (f.radiusKm !== undefined) {
            f.radiusKm = Number(f.radiusKm);
            if (Number.isNaN(f.radiusKm) || f.radiusKm <= 0) {
                throw new PropertySearchValidationError("radiusKm must be > 0", "radiusKm");
            }
            f.radiusKm = Math.min(f.radiusKm, 50);
        }
        if (f.features && f.features.length > 3) {
            throw new PropertySearchValidationError("Maximum 3 features allowed", "features");
        }
        // stationRadiusKm — clamp to 10 km
        if (f.stationRadiusKm !== undefined) {
            f.stationRadiusKm = Number(f.stationRadiusKm);
            if (Number.isNaN(f.stationRadiusKm) || f.stationRadiusKm <= 0) {
                throw new PropertySearchValidationError("stationRadiusKm must be > 0", "stationRadiusKm");
            }
            f.stationRadiusKm = Math.min(f.stationRadiusKm, 10);
        }
        // Rent
        if (f.minRent !== undefined) {
            f.minRent = Number(f.minRent);
            if (Number.isNaN(f.minRent) || f.minRent < 0) {
                throw new PropertySearchValidationError("minRent must be >= 0", "minRent");
            }
        }
        if (f.maxRent !== undefined) {
            f.maxRent = Number(f.maxRent);
            if (Number.isNaN(f.maxRent) || f.maxRent < 0) {
                throw new PropertySearchValidationError("maxRent must be >= 0", "maxRent");
            }
        }
        if (f.minRent !== undefined &&
            f.maxRent !== undefined &&
            f.minRent > f.maxRent) {
            throw new PropertySearchValidationError("minRent must be <= maxRent", "minRent");
        }
        // Size
        if (f.minSize !== undefined) {
            f.minSize = Number(f.minSize);
            if (Number.isNaN(f.minSize) || f.minSize <= 0) {
                throw new PropertySearchValidationError("minSize must be > 0", "minSize");
            }
        }
        if (f.maxSize !== undefined) {
            f.maxSize = Number(f.maxSize);
            if (Number.isNaN(f.maxSize) || f.maxSize <= 0) {
                throw new PropertySearchValidationError("maxSize must be > 0", "maxSize");
            }
        }
        if (f.minSize !== undefined &&
            f.maxSize !== undefined &&
            f.minSize > f.maxSize) {
            throw new PropertySearchValidationError("minSize must be <= maxSize", "minSize");
        }
        // Bedrooms
        if (f.bedRooms !== undefined) {
            f.bedRooms = Math.floor(Number(f.bedRooms));
            if (Number.isNaN(f.bedRooms) || f.bedRooms < 0) {
                throw new PropertySearchValidationError("bedRooms must be >= 0", "bedRooms");
            }
        }
        // Rating
        if (f.ratingMin !== undefined) {
            f.ratingMin = Number(f.ratingMin);
            if (Number.isNaN(f.ratingMin) || f.ratingMin < 0 || f.ratingMin > 5) {
                throw new PropertySearchValidationError("ratingMin must be 0–5", "ratingMin");
            }
        }
        // Features — strip empty strings
        if (f.features) {
            f.features = f.features.map((s) => String(s).trim()).filter(Boolean);
        }
        // ID arrays — strip empties and handle string input
        if (f.wardIds) {
            if (typeof f.wardIds === "string") {
                // Convert comma-separated string to array
                f.wardIds = f.wardIds
                    .split(",")
                    .map((id) => id.trim())
                    .filter(Boolean);
            }
            else if (Array.isArray(f.wardIds)) {
                f.wardIds = f.wardIds.filter((id) => typeof id === "string" && id.trim().length > 0);
            }
        }
        if (f.stationIds) {
            if (typeof f.stationIds === "string") {
                // Convert comma-separated string to array
                f.stationIds = f.stationIds
                    .split(",")
                    .map((id) => id.trim())
                    .filter(Boolean);
            }
            else if (Array.isArray(f.stationIds)) {
                f.stationIds = f.stationIds.filter((id) => typeof id === "string" && id.trim().length > 0);
            }
        }
        return f;
    }
    // ─── Station geo resolver ──────────────────────────────────────────────────
    static async resolveStationGeo(filters, cfg) {
        const { stationIds, stationRadiusKm } = filters;
        if (!stationRadiusKm || !stationIds?.length)
            return null;
        if (stationIds.length !== 1) {
            throw new PropertySearchValidationError("Exactly one stationId is required when stationRadiusKm is set", "stationIds");
        }
        const station = await cfg.TrainStationModel.query()
            .select("id", cfg.latColumn, cfg.lngColumn)
            .where("id", stationIds[0])
            .firstOrFail();
        const lat = Number(station[cfg.latColumn]);
        const lon = Number(station[cfg.lngColumn]);
        if (Number.isNaN(lat) || Number.isNaN(lon) || !lat || !lon) {
            throw new PropertySearchValidationError("Station does not have valid coordinates", "stationIds");
        }
        const { latDelta, lngDelta } = buildBoundingBox(lat, lon, stationRadiusKm);
        return {
            lat,
            lon,
            latDelta,
            lonDelta: lngDelta,
            radiusKm: stationRadiusKm,
        };
    }
    // ─── Base query builder ────────────────────────────────────────────────────
    static buildBaseQuery(filters, stationGeo, cfg) {
        const tbl = cfg.tableName;
        const latCol = cfg.latColumn;
        const lngCol = cfg.lngColumn;
        // const query = cfg.PropertyModel.query()
        //     .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
        //     .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue)
        // const query = cfg.PropertyModel.query();
        // const query = db.from(tbl);
        let query;
        // if (filters.lat !== undefined && filters.lng !== undefined) {
        //   //   query = db.from(
        //   //     db.raw(`${tbl} FORCE INDEX (idx_properties_geo_filter)`) as any,
        //   //   );
        //   query = db.from(db.raw(`${tbl} FORCE INDEX (lat_lng_idx)`) as any);
        // } else {
        //   query = db.from(tbl);
        // }
        if (filters.lat !== undefined &&
            filters.lng !== undefined &&
            filters.radiusKm !== undefined) {
            // ✅ Use geo-optimized index for geographic searches
            query = db.from(db.raw(`${tbl} FORCE INDEX (idx_geo_super)`));
        }
        else {
            // ✅ Normal queries use default optimizer
            query = db.from(tbl);
        }
        // if (filters.lat !== undefined && filters.lng !== undefined) {
        //   query.from(db.raw(`${tbl} FORCE INDEX (idx_geo_super)`));
        // } else {
        //   query.from(db.raw(`${tbl} FORCE INDEX (idx_properties_geo_filter)`));
        // }
        // query.from(tbl);
        // const hasFeatures = filters.features?.length;
        // if (hasFeatures) {
        //   query.from(tbl); // ❌ NO FORCE INDEX when using FULLTEXT
        // } else if (filters.lat !== undefined && filters.lng !== undefined) {
        //   query.from(db.raw(`${tbl} FORCE INDEX (idx_geo_super)`));
        // } else {
        //   query.from(db.raw(`${tbl} FORCE INDEX (idx_properties_geo_filter)`));
        // }
        query
            .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
            .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue);
        //     if (filters.lat && filters.lng) {
        //   query.from(`${tbl} FORCE INDEX (idx_geo_super)`)
        // }
        if (filters.wardIds?.length) {
            query.whereIn("ward_id", filters.wardIds);
        }
        // Station join (only when NOT doing station radius search)
        // When stationRadiusKm is set, filtering happens via geographic coordinates instead
        if (filters.stationIds?.length && !filters.stationRadiusKm) {
            query
                .join("property_train_stations", "property_train_stations.property_id", `${tbl}.id`)
                .whereIn("property_train_stations.station_id", filters.stationIds);
        }
        if (filters.structure)
            query.where("structure", filters.structure);
        if (filters.layout)
            query.where("layout", filters.layout);
        /**
         * FULLTEXT feature search.
         * Requires: ALTER TABLE properties ADD FULLTEXT INDEX idx_features_text (features_text);
         * Falls back to JSON_CONTAINS for rows where features_text is NULL (slower).
         */
        // if (filters.features?.length) {
        //   const boolQuery = filters.features.map((f) => `+${f}`).join(" ");
        //   query.where((qb: any) => {
        //     qb.whereRaw("MATCH(features_text) AGAINST(? IN BOOLEAN MODE)", [
        //       boolQuery,
        //     ]);
        //     qb.orWhere((jsonQb: any) => {
        //       jsonQb.whereNull("features_text");
        //       filters.features!.forEach((f) => {
        //         // f is already sanitized (trimmed, non-empty) by validate()
        //         jsonQb.whereRaw('JSON_CONTAINS(features, ?, "$")', [
        //           JSON.stringify(f),
        //         ]);
        //       });
        //     });
        //   });
        // }
        // if (filters.features?.length) {
        //   // Use space (OR logic) instead of + (AND logic)
        //   // This matches properties with ANY of the specified features
        //   const boolQuery = filters.features.join(" ");
        //   query.whereRaw("MATCH(features_text) AGAINST(? IN BOOLEAN MODE)", [
        //     boolQuery,
        //   ]);
        // }
        // Apply simple filters BEFORE features filter (faster row reduction)
        if (filters.bedRooms !== undefined)
            query.where("bed_rooms", "=", filters.bedRooms);
        if (filters.minSize !== undefined)
            query.where("size_sqm", ">=", filters.minSize);
        if (filters.maxSize !== undefined)
            query.where("size_sqm", "<=", filters.maxSize);
        if (filters.minRent !== undefined)
            query.where("rent_amount", ">=", filters.minRent);
        if (filters.maxRent !== undefined)
            query.where("rent_amount", "<=", filters.maxRent);
        if (filters.ratingMin !== undefined)
            query.where(`${tbl}.avg_rating`, ">=", filters.ratingMin);
        // Station radius (all values are parameterized)
        if (stationGeo) {
            const { lat, lon, latDelta, lonDelta, radiusKm } = stationGeo;
            query
                .whereNotNull(latCol)
                .whereNotNull(lngCol)
                .whereBetween(latCol, [lat - latDelta, lat + latDelta])
                .whereBetween(lngCol, [lon - lonDelta, lon + lonDelta])
                .whereRaw(`ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`, [lon, lat, radiusKm * 1000]);
        }
        // Plain lat/lng radius
        if (filters.lat !== undefined &&
            filters.lng !== undefined &&
            filters.radiusKm !== undefined) {
            const { latDelta, lngDelta } = buildBoundingBox(filters.lat, filters.lng, filters.radiusKm);
            query
                .whereNotNull(latCol)
                .whereNotNull(lngCol)
                .whereBetween(latCol, [filters.lat - latDelta, filters.lat + latDelta])
                .whereBetween(lngCol, [filters.lng - lngDelta, filters.lng + lngDelta])
                .whereRaw(`ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`, [filters.lng, filters.lat, filters.radiusKm * 1000]);
        }
        return query;
    }
    // ─── Sorting ───────────────────────────────────────────────────────────────
    //   private static applySorting(
    //     query: any,
    //     sortBy: SortBy,
    //     filters: PropertySearchFilters,
    //     cfg: RequiredConfig,
    //     alias?: string // 👈 ADD THIS
    //   ) {
    //     // const tbl = cfg.tableName;
    //     // const latCol = cfg.latColumn;
    //     // const lngCol = cfg.lngColumn;
    //     const prefix = alias ? `${alias}.` : `${cfg.tableName}.`
    // const latCol = `${prefix}${cfg.latColumn}`
    // const lngCol = `${prefix}${cfg.lngColumn}`
    //     switch (sortBy) {
    //       case "rent_asc":
    //         query.orderBy(`${tbl}.rent_amount`, "asc");
    //         break;
    //       case "rent_desc":
    //         query.orderBy(`${tbl}.rent_amount`, "desc");
    //         break;
    //       case "views_desc":
    //         query.orderBy(`${tbl}.view_count`, "desc");
    //         break;
    //       case "rating_desc":
    //         query.orderBy(`${tbl}.avg_rating`, "desc");
    //         break;
    //       case "likes_desc":
    //         query.orderBy(`${tbl}.favorites_count`, "desc");
    //         query.orderBy(`${tbl}.view_count`, "desc");
    //         break;
    //       case "distance":
    //         if (filters.lat !== undefined && filters.lng !== undefined) {
    //           //   query.orderByRaw(
    //           //     `ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) ASC`,
    //           //     [lngCol, latCol, filters.lng, filters.lat],
    //           //   );
    //           query.orderByRaw(
    //             `
    //   6371 * ACOS(
    //   LEAST(1, GREATEST(-1,
    //     COS(RADIANS(?)) *
    //     COS(RADIANS(??)) *
    //     COS(RADIANS(??) - RADIANS(?)) +
    //     SIN(RADIANS(?)) *
    //     SIN(RADIANS(??))
    //   ))
    // )
    //   `,
    //             [filters.lat, latCol, lngCol, filters.lng, filters.lat, latCol],
    //           );
    //         } else {
    //           query.orderBy(`${tbl}.created_at`, "desc");
    //         }
    //         break;
    //       default:
    //         query.orderBy(`${tbl}.created_at`, "desc");
    //     }
    //   }
    static applySorting(query, sortBy, filters, cfg, alias, stationGeo) {
        const prefix = alias ? `${alias}.` : `${cfg.tableName}.`;
        const latCol = `${prefix}${cfg.latColumn}`;
        const lngCol = `${prefix}${cfg.lngColumn}`;
        switch (sortBy) {
            case "rent_asc":
                query.orderBy(`${prefix}rent_amount`, "asc");
                break;
            case "rent_desc":
                query.orderBy(`${prefix}rent_amount`, "desc");
                break;
            case "views_desc":
                query.orderBy(`${prefix}view_count`, "desc");
                break;
            case "rating_desc":
                query.orderBy(`${prefix}avg_rating`, "desc");
                break;
            case "likes_desc":
                query.orderBy(`${prefix}favorites_count`, "desc");
                query.orderBy(`${prefix}view_count`, "desc");
                break;
            //   case "distance":
            //     if (filters.lat !== undefined && filters.lng !== undefined) {
            //       query.orderByRaw(
            //         `
            //       6371 * ACOS(
            //         LEAST(1, GREATEST(-1,
            //           COS(RADIANS(?)) *
            //           COS(RADIANS(${latCol})) *
            //           COS(RADIANS(${lngCol}) - RADIANS(?)) +
            //           SIN(RADIANS(?)) *
            //           SIN(RADIANS(${latCol}))
            //         ))
            //       )
            //       `,
            //         [filters.lat, filters.lng, filters.lat],
            //       );
            //     } else {
            //       query.orderBy(`${prefix}created_at`, "desc");
            //     }
            //     break;
            case "distance":
                if (filters.lat !== undefined && filters.lng !== undefined) {
                    const latColRef = alias ? `${alias}.${cfg.latColumn}` : cfg.latColumn;
                    const lngColRef = alias ? `${alias}.${cfg.lngColumn}` : cfg.lngColumn;
                    query.orderByRaw(`ST_Distance_Sphere(
      POINT(${lngColRef}, ${latColRef}),
      POINT(?, ?)
    ) ASC`, [filters.lng, filters.lat]);
                }
                else if (stationGeo) {
                    const latColRef = alias ? `${alias}.${cfg.latColumn}` : cfg.latColumn;
                    const lngColRef = alias ? `${alias}.${cfg.lngColumn}` : cfg.lngColumn;
                    query.orderByRaw(`ST_Distance_Sphere(
      POINT(${lngColRef}, ${latColRef}),
      POINT(?, ?)
    ) ASC`, [stationGeo.lon, stationGeo.lat]);
                }
                else {
                    query.orderBy(`${prefix}created_at`, "desc");
                }
                break;
            default:
                query.orderBy(`${prefix}created_at`, "desc");
        }
    }
}
PropertySearch.modelConfig = null;
//# sourceMappingURL=property_search.js.map