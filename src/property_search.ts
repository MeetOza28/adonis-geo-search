import db from "@adonisjs/lucid/services/db";
import { buildBoundingBox } from "./geo_mixin.js";

interface PropertyRow {
  id: string;
  name: string;
  slug: string;
  rentAmount: number;
  viewCount: number;
  layout: string;
  bedRooms: number;
  latitude: number;
  longitude: number;
  distance_km?: number;
}
export interface GeoSearchModelConfig {
  PropertyModel: any;
  TrainStationModel: any;
  latColumn?: string;
  lngColumn?: string;
  softDeleteColumn?: string;
  statusColumn?: string;
  publishedValue?: string;
  tableName?: string;
}

type RequiredConfig = Required<GeoSearchModelConfig>;

export type SortBy =
  | "rent_asc"
  | "rent_desc"
  | "views_desc"
  | "rating_desc"
  | "likes_desc"
  | "latest"
  | "distance";

export interface PropertySearchFilters {
  wardIds?: string[] | string;
  stationIds?: string[] | string;
  stationRadiusKm?: number;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  structure?: "apartment" | "mansion" | "house";
  layout?: string;
  bedRooms?: number;
  minSize?: number;
  maxSize?: number;
  features?: string[];
  minRent?: number;
  maxRent?: number;
  ratingMin?: number;
  sortBy?: SortBy;
}

export interface PropertySearchOptions {
  page?: number;
  limit?: number;
  includeTotal?: boolean;
  includeDistance?: boolean;
}

export interface PropertySearchResult {
  rows: Record<string, unknown>[];
  total: number;
  page: number;
  limit: number;
}

export class PropertySearchValidationError extends Error {
  constructor(
    message: string,
    public readonly field: string,
  ) {
    super(message);
    this.name = "PropertySearchValidationError";
  }
}

interface StationGeo {
  lat: number;
  lon: number;
  latDelta: number;
  lonDelta: number;
  radiusKm: number;
}

export class PropertySearch {
  private static modelConfig: RequiredConfig | null = null;

  static configure(config: GeoSearchModelConfig): void {
    if (!config.PropertyModel) {
      throw new Error("[adonis-geo-search] configure() requires PropertyModel");
    }
    if (!config.TrainStationModel) {
      throw new Error(
        "[adonis-geo-search] configure() requires TrainStationModel",
      );
    }

    PropertySearch.modelConfig = {
      latColumn: "latitude",
      lngColumn: "longitude",
      softDeleteColumn: "deleted_at",
      statusColumn: "status",
      publishedValue: "published",
      tableName: "properties",
      ...config,
    } as RequiredConfig;
  }

  private static getConfig(): RequiredConfig {
    if (!PropertySearch.modelConfig) {
      throw new Error(
        "[adonis-geo-search] PropertySearch.configure() must be called before search(). " +
          "Call it in a start file or service provider.",
      );
    }
    return PropertySearch.modelConfig;
  }

  static async search(
    rawFilters: PropertySearchFilters = {},
    options: PropertySearchOptions = {},
  ): Promise<PropertySearchResult> {
    const cfg = this.getConfig();

    const filters = this.validate(rawFilters);

    const page = Math.max(Math.floor(Number(options.page) || 1), 1);
    const limit = Math.min(
      Math.max(Math.floor(Number(options.limit) || 20), 1),
      100,
    );
    const offset = (page - 1) * limit;

    const includeTotal = options.includeTotal ?? true;
    const includeDistance = options.includeDistance ?? false;

    const stationGeo = await this.resolveStationGeo(filters, cfg);

    const tbl = cfg.tableName;
    const latCol = cfg.latColumn;
    const lngCol = cfg.lngColumn;

    let total = 0;

    if (includeTotal) {
      const countQuery = cfg.PropertyModel.query()
        .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
        .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue);

      if (filters.wardIds?.length) {
        countQuery.whereIn("ward_id", filters.wardIds as string[]);
      }

      if (filters.stationIds?.length && !filters.stationRadiusKm) {
        countQuery
          .join(
            "property_train_stations",
            "property_train_stations.property_id",
            `${tbl}.id`,
          )
          .whereIn(
            "property_train_stations.station_id",
            filters.stationIds as string[],
          );
      }

      if (filters.structure) {
        countQuery.where("structure", filters.structure);
      }

      if (filters.layout) {
        countQuery.where("layout", filters.layout);
      }

      if (filters.features?.length) {
        const booleanQuery = filters.features!.map((f) => `+${f}`).join(" ");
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
        const { latDelta, lngDelta } = buildBoundingBox(
          filters.lat,
          filters.lng,
          filters.radiusKm,
        );

        countQuery
          .whereBetween(`${tbl}.latitude`, [
            filters.lat - latDelta,
            filters.lat + latDelta,
          ])
          .whereBetween(`${tbl}.longitude`, [
            filters.lng - lngDelta,
            filters.lng + lngDelta,
          ]);

        countQuery.whereRaw(
          `ST_Distance_Sphere(
    POINT(${tbl}.longitude, ${tbl}.latitude),
    POINT(?, ?)
  ) <= ?`,
          [filters.lng, filters.lat, filters.radiusKm * 1000],
        );
      }

      if (stationGeo) {
        const { lat, lon, latDelta, lonDelta } = stationGeo;

        countQuery
          .whereBetween(`${tbl}.latitude`, [lat - latDelta, lat + latDelta])
          .whereBetween(`${tbl}.longitude`, [lon - lonDelta, lon + lonDelta]);
      }

      const result = await countQuery.count(`${cfg.tableName}.id as total`);
      total = Number(result[0].$extras?.total ?? 0);
    }

    let preLimit = 5000;
    if (filters.wardIds?.length && !filters.features?.length && !filters.lat) {
      preLimit = Math.min(limit * 3, 500);
    }

    let preIndexHint = `${tbl}`;

    if (filters.features?.length) {
      preIndexHint = `${tbl}`; 
    } else if (filters.wardIds?.length) {
      preIndexHint = `${tbl} FORCE INDEX (idx_ward_status_optimized)`;
    } else if (filters.lat && filters.lng && filters.radiusKm) {
      preIndexHint = `${tbl} FORCE INDEX (idx_geo_super)`;
    } else if (filters.stationIds?.length && filters.stationRadiusKm) {
      preIndexHint = `${tbl} FORCE INDEX (idx_geo_super)`;
    } else if (filters.sortBy === "rating_desc") {
      preIndexHint = `${tbl} FORCE INDEX (idx_rating_covering)`;
    } else if (filters.sortBy === "views_desc") {
      preIndexHint = `${tbl} FORCE INDEX (idx_views_covering)`;
    } else if (filters.sortBy === "likes_desc") {
      preIndexHint = `${tbl} FORCE INDEX (idx_likes_covering)`;
    } else if (
      filters.sortBy === "rent_asc" ||
      filters.sortBy === "rent_desc"
    ) {
      preIndexHint = `${tbl} FORCE INDEX (idx_rent_covering)`;
    } else if (filters.sortBy === "latest") {
      preIndexHint = `${tbl} FORCE INDEX (idx_latest_covering)`;
    } else if (filters.ratingMin !== undefined) {
      preIndexHint = `${tbl} FORCE INDEX (idx_rating_filter_covering)`;
    } else if (filters.minSize !== undefined || filters.maxSize !== undefined) {
      preIndexHint = `${tbl} FORCE INDEX (idx_size_covering)`;
    } else if (filters.minRent !== undefined || filters.maxRent !== undefined) {
      preIndexHint = `${tbl} FORCE INDEX (idx_rent_filter_covering)`;
    } else if (
      filters.structure ||
      filters.layout ||
      filters.bedRooms !== undefined
    ) {
      preIndexHint = `${tbl} FORCE INDEX (idx_complex_filter_covering)`;
    } else if (!filters.sortBy || filters.sortBy === "distance") {
      preIndexHint = `${tbl} FORCE INDEX (idx_latest_covering)`;
    } else {
      preIndexHint = `${tbl} FORCE INDEX (idx_search_fast)`;
    }

    const sortColumns = ["views_desc", "rating_desc", "likes_desc"].includes(
      filters.sortBy ?? "",
    )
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
          `${tbl}.created_at`, 
        ];

    const preQuery = db
      .query()
      .from(db.raw(preIndexHint) as any)
      .select(sortColumns)
      .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
      .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue);

    if (filters.wardIds?.length) {
      preQuery.whereIn("ward_id", filters.wardIds as string[]);
    }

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

    if (filters.ratingMin !== undefined)
      preQuery.where("avg_rating", ">=", filters.ratingMin);

    if (filters.features?.length) {
      preQuery.where("created_at", ">", db.raw("NOW() - INTERVAL 2 YEAR"));
      const booleanQuery = filters.features.map((f) => `+${f}`).join(" ");

      preQuery.whereRaw("MATCH(features_text) AGAINST(? IN BOOLEAN MODE)", [
        booleanQuery,
      ]);
    }

    if (
      filters.lat !== undefined &&
      filters.lng !== undefined &&
      filters.radiusKm !== undefined
    ) {
      const { latDelta, lngDelta } = buildBoundingBox(
        filters.lat,
        filters.lng,
        filters.radiusKm,
      );
      preQuery
        .whereNotNull(latCol)
        .whereNotNull(lngCol)
        .whereBetween(latCol, [filters.lat - latDelta, filters.lat + latDelta])
        .whereBetween(lngCol, [filters.lng - lngDelta, filters.lng + lngDelta])
        .whereRaw(
          `ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`,
          [filters.lng, filters.lat, filters.radiusKm * 1000],
        );
    }

    if (stationGeo) {
      const { lat, lon, latDelta, lonDelta, radiusKm } = stationGeo;
      preQuery
        .whereNotNull(latCol)
        .whereNotNull(lngCol)
        .whereBetween(latCol, [lat - latDelta, lat + latDelta])
        .whereBetween(lngCol, [lon - lonDelta, lon + lonDelta])
        .whereRaw(
          `ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`,
          [lon, lat, radiusKm * 1000],
        );
    }

    this.applySorting(
      preQuery,
      filters.sortBy ?? "latest",
      filters,
      cfg,
      "",
      stationGeo,
    );

    preQuery.limit(preLimit);

    const preRows = await preQuery;
    const allIds = preRows.map((r: any) => r.id);

    const ids = allIds.slice(offset, offset + limit);

    if (!ids.length) {
      return { rows: [], total, page, limit };
    }

    const rowsQuery = db.from(tbl).whereIn(`${tbl}.id`, ids);

    if (ids.length > 0) {
      const caseWhen = ids
        .map((id: string, idx: number) => `WHEN '${id}' THEN ${idx}`)
        .join(" ");
      rowsQuery.orderByRaw(`CASE ${tbl}.id ${caseWhen} ELSE 999999 END`);
    }

    rowsQuery.select(
      db.raw(`${tbl}.id as id`),
      db.raw(`${tbl}.name as name`),
      db.raw(`${tbl}.slug as slug`),
      db.raw(`${tbl}.rent_amount as rentAmount`),
      db.raw(`${tbl}.view_count as viewCount`),
      db.raw(`${tbl}.avg_rating as rating`),
      db.raw(`${tbl}.layout as layout`),
      db.raw(`${tbl}.bed_rooms as bedRooms`),
      db.raw(`${tbl}.${latCol} as latitude`),
      db.raw(`${tbl}.${lngCol} as longitude`),

      ...(filters.lat !== undefined && filters.lng !== undefined
        ? [
            db.raw(
              `ROUND(
            ST_Distance_Sphere(
              POINT(${tbl}.${lngCol}, ${tbl}.${latCol}),
              POINT(?, ?)
            ) / 1000,
            3
          ) as distance_km`,
              [filters.lng, filters.lat],
            ),
          ]
        : []),
    );

    let rows = (await rowsQuery) as PropertyRow[];

    return {
      rows: rows as unknown as Record<string, unknown>[],
      total,
      page,
      limit,
    };
  }

  private static async searchByFeaturesOnly(
    filters: PropertySearchFilters,
    cfg: RequiredConfig,
    page: number,
    limit: number,
    offset: number,
    options: PropertySearchOptions,
  ): Promise<PropertySearchResult> {
    const tbl = cfg.tableName;
    const latCol = cfg.latColumn;
    const lngCol = cfg.lngColumn;
    const booleanQuery = filters.features!.map((f) => `+${f}`).join(" ");

    const sortBy = filters.sortBy ?? "latest";
    let orderByClause: string;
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
        orderByClause = `${tbl}.created_at DESC`; 
    }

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

    let total = 0;

    if (options.includeTotal) {
      const countResult = await db.rawQuery(
        `
    SELECT COUNT(*) as total
    FROM ${tbl}
    WHERE
      ${tbl}.${cfg.softDeleteColumn} IS NULL
      AND ${tbl}.${cfg.statusColumn} = ?
      AND MATCH(features_text) AGAINST(? IN BOOLEAN MODE)
  `,
        [cfg.publishedValue, booleanQuery],
      );

      total = countResult[0][0].total;
    }

    return {
      rows: rows as unknown as Record<string, unknown>[],
      total,
      page,
      limit,
    };
  }

  private static validate(raw: PropertySearchFilters): PropertySearchFilters {
    const f: PropertySearchFilters = { ...raw };

    const hasLat = f.lat !== undefined;
    const hasLng = f.lng !== undefined;
    if (hasLat !== hasLng) {
      throw new PropertySearchValidationError(
        "lat and lng must be provided together",
        hasLat ? "lng" : "lat",
      );
    }
    if (hasLat && hasLng) {
      f.lat = Number(f.lat);
      f.lng = Number(f.lng);
      if (Number.isNaN(f.lat) || f.lat < -90 || f.lat > 90) {
        throw new PropertySearchValidationError(
          "lat must be between -90 and 90",
          "lat",
        );
      }
      if (Number.isNaN(f.lng) || f.lng < -180 || f.lng > 180) {
        throw new PropertySearchValidationError(
          "lng must be between -180 and 180",
          "lng",
        );
      }
    }

    if (f.radiusKm !== undefined) {
      f.radiusKm = Number(f.radiusKm);
      if (Number.isNaN(f.radiusKm) || f.radiusKm <= 0) {
        throw new PropertySearchValidationError(
          "radiusKm must be > 0",
          "radiusKm",
        );
      }
      f.radiusKm = Math.min(f.radiusKm, 50);
    }

    if (f.features && f.features.length > 3) {
      throw new PropertySearchValidationError(
        "Maximum 3 features allowed",
        "features",
      );
    }

    if (f.stationRadiusKm !== undefined) {
      f.stationRadiusKm = Number(f.stationRadiusKm);
      if (Number.isNaN(f.stationRadiusKm) || f.stationRadiusKm <= 0) {
        throw new PropertySearchValidationError(
          "stationRadiusKm must be > 0",
          "stationRadiusKm",
        );
      }
      f.stationRadiusKm = Math.min(f.stationRadiusKm, 10);
    }

    if (f.minRent !== undefined) {
      f.minRent = Number(f.minRent);
      if (Number.isNaN(f.minRent) || f.minRent < 0) {
        throw new PropertySearchValidationError(
          "minRent must be >= 0",
          "minRent",
        );
      }
    }
    if (f.maxRent !== undefined) {
      f.maxRent = Number(f.maxRent);
      if (Number.isNaN(f.maxRent) || f.maxRent < 0) {
        throw new PropertySearchValidationError(
          "maxRent must be >= 0",
          "maxRent",
        );
      }
    }
    if (
      f.minRent !== undefined &&
      f.maxRent !== undefined &&
      f.minRent > f.maxRent
    ) {
      throw new PropertySearchValidationError(
        "minRent must be <= maxRent",
        "minRent",
      );
    }

    if (f.minSize !== undefined) {
      f.minSize = Number(f.minSize);
      if (Number.isNaN(f.minSize) || f.minSize <= 0) {
        throw new PropertySearchValidationError(
          "minSize must be > 0",
          "minSize",
        );
      }
    }
    if (f.maxSize !== undefined) {
      f.maxSize = Number(f.maxSize);
      if (Number.isNaN(f.maxSize) || f.maxSize <= 0) {
        throw new PropertySearchValidationError(
          "maxSize must be > 0",
          "maxSize",
        );
      }
    }
    if (
      f.minSize !== undefined &&
      f.maxSize !== undefined &&
      f.minSize > f.maxSize
    ) {
      throw new PropertySearchValidationError(
        "minSize must be <= maxSize",
        "minSize",
      );
    }

    if (f.bedRooms !== undefined) {
      f.bedRooms = Math.floor(Number(f.bedRooms));
      if (Number.isNaN(f.bedRooms) || f.bedRooms < 0) {
        throw new PropertySearchValidationError(
          "bedRooms must be >= 0",
          "bedRooms",
        );
      }
    }

    if (f.ratingMin !== undefined) {
      f.ratingMin = Number(f.ratingMin);
      if (Number.isNaN(f.ratingMin) || f.ratingMin < 0 || f.ratingMin > 5) {
        throw new PropertySearchValidationError(
          "ratingMin must be 0–5",
          "ratingMin",
        );
      }
    }

    if (f.features) {
      f.features = f.features.map((s) => String(s).trim()).filter(Boolean);
    }

    if (f.wardIds) {
      if (typeof f.wardIds === "string") {
        f.wardIds = f.wardIds
          .split(",")
          .map((id: string) => id.trim())
          .filter(Boolean) as any;
      } else if (Array.isArray(f.wardIds)) {
        f.wardIds = f.wardIds.filter(
          (id) => typeof id === "string" && id.trim().length > 0,
        ) as any;
      }
    }
    if (f.stationIds) {
      if (typeof f.stationIds === "string") {
        f.stationIds = f.stationIds
          .split(",")
          .map((id: string) => id.trim())
          .filter(Boolean) as any;
      } else if (Array.isArray(f.stationIds)) {
        f.stationIds = f.stationIds.filter(
          (id) => typeof id === "string" && id.trim().length > 0,
        ) as any;
      }
    }

    return f;
  }

  private static async resolveStationGeo(
    filters: PropertySearchFilters,
    cfg: RequiredConfig,
  ): Promise<StationGeo | null> {
    const { stationIds, stationRadiusKm } = filters;
    if (!stationRadiusKm || !stationIds?.length) return null;

    if (stationIds.length !== 1) {
      throw new PropertySearchValidationError(
        "Exactly one stationId is required when stationRadiusKm is set",
        "stationIds",
      );
    }

    const station = await cfg.TrainStationModel.query()
      .select("id", cfg.latColumn, cfg.lngColumn)
      .where("id", stationIds[0])
      .firstOrFail();

    const lat = Number(station[cfg.latColumn]);
    const lon = Number(station[cfg.lngColumn]);

    if (Number.isNaN(lat) || Number.isNaN(lon) || !lat || !lon) {
      throw new PropertySearchValidationError(
        "Station does not have valid coordinates",
        "stationIds",
      );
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

  private static buildBaseQuery(
    filters: PropertySearchFilters,
    stationGeo: StationGeo | null,
    cfg: RequiredConfig,
  ) {
    const tbl = cfg.tableName;
    const latCol = cfg.latColumn;
    const lngCol = cfg.lngColumn;

    let query: any;

    if (
      filters.lat !== undefined &&
      filters.lng !== undefined &&
      filters.radiusKm !== undefined
    ) {
      query = db.from(db.raw(`${tbl} FORCE INDEX (idx_geo_super)`) as any);
    } else {
      query = db.from(tbl);
    }

    query
      .whereNull(`${tbl}.${cfg.softDeleteColumn}`)
      .where(`${tbl}.${cfg.statusColumn}`, cfg.publishedValue);

    if (filters.wardIds?.length) {
      query.whereIn("ward_id", filters.wardIds as string[]);
    }

    if (filters.stationIds?.length && !filters.stationRadiusKm) {
      query
        .join(
          "property_train_stations",
          "property_train_stations.property_id",
          `${tbl}.id`,
        )
        .whereIn(
          "property_train_stations.station_id",
          filters.stationIds as string[],
        );
    }

    if (filters.structure) query.where("structure", filters.structure);
    if (filters.layout) query.where("layout", filters.layout);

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

    if (stationGeo) {
      const { lat, lon, latDelta, lonDelta, radiusKm } = stationGeo;
      query
        .whereNotNull(latCol)
        .whereNotNull(lngCol)
        .whereBetween(latCol, [lat - latDelta, lat + latDelta])
        .whereBetween(lngCol, [lon - lonDelta, lon + lonDelta])
        .whereRaw(
          `ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`,
          [lon, lat, radiusKm * 1000],
        );
    }

    if (
      filters.lat !== undefined &&
      filters.lng !== undefined &&
      filters.radiusKm !== undefined
    ) {
      const { latDelta, lngDelta } = buildBoundingBox(
        filters.lat,
        filters.lng,
        filters.radiusKm,
      );
      query
        .whereNotNull(latCol)
        .whereNotNull(lngCol)
        .whereBetween(latCol, [filters.lat - latDelta, filters.lat + latDelta])
        .whereBetween(lngCol, [filters.lng - lngDelta, filters.lng + lngDelta])
        .whereRaw(
          `ST_Distance_Sphere(POINT(${lngCol}, ${latCol}), POINT(?, ?)) <= ?`,
          [filters.lng, filters.lat, filters.radiusKm * 1000],
        );
    }

    return query;
  }

  private static applySorting(
    query: any,
    sortBy: SortBy,
    filters: PropertySearchFilters,
    cfg: RequiredConfig,
    alias?: string,
    stationGeo?: StationGeo | null,
  ) {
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

      case "distance":
        if (filters.lat !== undefined && filters.lng !== undefined) {
          const latColRef = alias ? `${alias}.${cfg.latColumn}` : cfg.latColumn;
          const lngColRef = alias ? `${alias}.${cfg.lngColumn}` : cfg.lngColumn;

          query.orderByRaw(
            `ST_Distance_Sphere(
      POINT(${lngColRef}, ${latColRef}),
      POINT(?, ?)
    ) ASC`,
            [filters.lng, filters.lat],
          );
        } else if (stationGeo) {
          const latColRef = alias ? `${alias}.${cfg.latColumn}` : cfg.latColumn;
          const lngColRef = alias ? `${alias}.${cfg.lngColumn}` : cfg.lngColumn;

          query.orderByRaw(
            `ST_Distance_Sphere(
      POINT(${lngColRef}, ${latColRef}),
      POINT(?, ?)
    ) ASC`,
            [stationGeo.lon, stationGeo.lat],
          );
        } else {
          query.orderBy(`${prefix}created_at`, "desc");
        }
        break;

      default:
        query.orderBy(`${prefix}created_at`, "desc");
    }
  }
}
