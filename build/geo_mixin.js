// /**
//  * adonis-geo-search — src/geo_mixin.ts
//  *
//  * Lucid model mixin that adds three geospatial query SCOPES.
//  *
//  * FIX: scopes receive an existing query and mutate it in-place.
//  * They do NOT call this.query() so they never lose previously
//  * applied filters when chained.
//  *
//  * Usage:
//  *   Property.query()
//  *     .where('status', 'published')          // ← preserved
//  *     .apply((scopes) => scopes.withinRadius({ lat: 35.68, lng: 139.69, radiusKm: 2 }))
//  *     .limit(20)
//  *
//  * Requires MySQL 8+ or MariaDB 10.5+ (ST_Distance_Sphere).
//  * Requires NUMERIC latitude / longitude columns on the model table.
//  */
// // import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
// import db from "@adonisjs/lucid/services/db";
// // import type { ModelQueryBuilderContract } from "@adonisjs/lucid/types/model";
// // ─── Types ────────────────────────────────────────────────────────────────────
// export interface GeoPoint {
//   lat: number;
//   lng: number;
// }
// export interface WithinRadiusOptions extends GeoPoint {
//   /** Search radius in kilometres. Must be > 0. Hard-capped at 50 km. */
//   radiusKm: number;
//   /** Override latitude column name. Default: 'latitude' */
//   latCol?: string;
//   /** Override longitude column name. Default: 'longitude' */
//   lngCol?: string;
// }
// // ─── Shared bounding-box helper (used by mixin + PropertySearch) ──────────────
// export function buildBoundingBox(lat: number, lng: number, radiusKm: number) {
//   const latDelta = radiusKm / 111.32;
//   const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.0001);
//   const lngDelta = radiusKm / (111.32 * cosLat);
//   return { latDelta, lngDelta };
// }
// // ─── Mixin ────────────────────────────────────────────────────────────────────
// type AnyModel = new (...args: any[]) => any;
// export function GeoSearchMixin<T extends AnyModel>(Base: T): T {
//   class GeoSearch extends Base {
//     /**
//      * SCOPE — filter rows within `radiusKm` of the given point.
//      *
//      * Applies to an EXISTING query (no new query created).
//      * Chain freely — previously applied filters are preserved.
//      *
//      * Strategy: bounding-box pre-filter (cheap index scan) →
//      *           exact ST_Distance_Sphere on the small remaining set.
//      *
//      * NOTE: requires NUMERIC (non-null-able or indexed) lat/lng columns.
//      *
//      * @example
//      *   Property.query()
//      *     .where('status', 'published')
//      *     .apply((scopes) => scopes.withinRadius({ lat: 35.68, lng: 139.69, radiusKm: 2 }))
//      */
//     static withinRadius(
//     //   query: ModelQueryBuilderContract<any>,
//     query: any,
//       options: WithinRadiusOptions,
//     ) {
//       const { lat, lng, radiusKm } = options;
//       if (radiusKm <= 0) {
//         throw new Error("radiusKm must be > 0");
//       }
//       const latCol = options.latCol ?? "latitude";
//       const lngCol = options.lngCol ?? "longitude";
//       const { latDelta, lngDelta } = buildBoundingBox(lat, lng, radiusKm);
//       return (query as any)
//         .whereNotNull(latCol)
//         .whereNotNull(lngCol)
//         .whereBetween(latCol, [lat - latDelta, lat + latDelta])
//         .whereBetween(lngCol, [lng - lngDelta, lng + lngDelta])
//         .whereRaw(
//           `ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) / 1000 <= ?`,
//           [lngCol, latCol, lng, lat, radiusKm],
//         );
//     }
//     /**
//      * SCOPE — order rows by ascending distance from the given point.
//      * Does NOT filter. Pair with .withinRadius() for a hard cut-off.
//      *
//      * @example
//      *   TrainStation.query()
//      *     .apply((scopes) => scopes.nearestTo({ lat: 35.68, lng: 139.69 }))
//      *     .limit(5)
//      */
//     static nearestTo(
//     //   query: ModelQueryBuilderContract<any>,
//     query: any,
//       point: GeoPoint & { latCol?: string; lngCol?: string },
//     ) {
//       const latCol = point.latCol ?? "latitude";
//       const lngCol = point.lngCol ?? "longitude";
//       return (query as any)
//         .whereNotNull(latCol)
//         .whereNotNull(lngCol)
//         .orderByRaw(`ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) ASC`, [
//           lngCol,
//           latCol,
//           point.lng,
//           point.lat,
//         ]);
//     }
//     /**
//      * SCOPE — SELECT a computed `distance_km` extra column.
//      * Access the value via row.$extras.distance_km
//      *
//      * @example
//      *   const rows = await Property.query()
//      *     .apply((s) => s.withinRadius({ lat: 35.68, lng: 139.69, radiusKm: 3 }))
//      *     .apply((s) => s.distanceFrom(35.68, 139.69))
//      *     .select('id', 'name', 'rent_amount')
//      *
//      *   rows[0].$extras.distance_km  // → 0.843
//      */
//     // static distanceFrom(
//     //     query: ModelQueryBuilderContract<any>,
//     //     lat: number,
//     //     lng: number,
//     //     latCol: string = 'latitude',
//     //     lngCol: string = 'longitude'
//     // ) {
//     //     return (query as any).selectRaw(
//     //         `ROUND(ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) / 1000, 3) AS distance_km`,
//     //         [lngCol, latCol, lng, lat]
//     //     )
//     // }
//     static distanceFrom(
//       query: any,
//       lat: number,
//       lng: number,
//       latCol = "latitude",
//       lngCol = "longitude",
//     ) {
//       return query.select(
//         db.raw(
//           `ROUND(ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) / 1000, 3) AS distance_km`,
//           [lngCol, latCol, lng, lat],
//         ),
//       );
//     }
//   }
//   return GeoSearch as T
// }
import db from "@adonisjs/lucid/services/db";
// ─── Shared bounding-box helper (used by mixin + PropertySearch) ──────────────
export function buildBoundingBox(lat, lng, radiusKm) {
    const latDelta = radiusKm / 111.32;
    const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.0001);
    const lngDelta = radiusKm / (111.32 * cosLat);
    return { latDelta, lngDelta };
}
export function GeoSearchMixin(Base) {
    return class extends Base {
        constructor(...args) {
            super(...args);
        }
        static withinRadius(query, options) {
            const { lat, lng, radiusKm } = options;
            if (radiusKm <= 0) {
                throw new Error("radiusKm must be > 0");
            }
            const latCol = options.latCol ?? "latitude";
            const lngCol = options.lngCol ?? "longitude";
            const latDelta = radiusKm / 111.32;
            const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.0001);
            const lngDelta = radiusKm / (111.32 * cosLat);
            return query
                .whereNotNull(latCol)
                .whereNotNull(lngCol)
                .whereBetween(latCol, [lat - latDelta, lat + latDelta])
                .whereBetween(lngCol, [lng - lngDelta, lng + lngDelta]);
            // .whereRaw(
            //   `ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) / 1000 <= ?`,
            //   [lngCol, latCol, lng, lat, radiusKm]
            // )
            //       .whereRaw(
            // `
            // 6371 * ACOS(
            //   LEAST(1, GREATEST(-1,
            //     COS(RADIANS(?)) *
            //     COS(RADIANS(??)) *
            //     COS(RADIANS(??) - RADIANS(?)) +
            //     SIN(RADIANS(?)) *
            //     SIN(RADIANS(??))
            //   ))
            // ) <= ?
            // `,
            // [lat, latCol, lngCol, lng, lat, latCol, radiusKm]
            // )
        }
        //   static nearestTo(query: any, point: any) {
        //     const latCol = point.latCol ?? "latitude";
        //     const lngCol = point.lngCol ?? "longitude";
        //     const { latDelta, lngDelta } = buildBoundingBox(point.lat, point.lng, 50)
        //     return query.whereBetween(latCol, [point.lat - latDelta, point.lat + latDelta])
        // .whereBetween(lngCol, [point.lng - lngDelta, point.lng + lngDelta]).orderByRaw(
        //       `
        //   6371 * ACOS(
        //     LEAST(1, GREATEST(-1,
        //       COS(RADIANS(?)) *
        //       COS(RADIANS(??)) *
        //       COS(RADIANS(??) - RADIANS(?)) +
        //       SIN(RADIANS(?)) *
        //       SIN(RADIANS(??))
        //     ))
        //   ) ASC
        //   `,
        //       [point.lat, latCol, lngCol, point.lng, point.lat, latCol],
        //     );
        //   }
        static nearestTo(query, point) {
            if (typeof point.lat !== 'number' || typeof point.lng !== 'number') {
                throw new Error('nearestTo requires valid lat/lng');
            }
            const latCol = point.latCol ?? "latitude";
            const lngCol = point.lngCol ?? "longitude";
            const { latDelta, lngDelta } = buildBoundingBox(point.lat, point.lng, 50);
            return query
                .whereBetween(latCol, [point.lat - latDelta, point.lat + latDelta])
                .whereBetween(lngCol, [point.lng - lngDelta, point.lng + lngDelta])
                .orderByRaw(`
      6371 * ACOS(
        LEAST(1, GREATEST(-1,
          COS(RADIANS(?)) *
          COS(RADIANS(??)) *
          COS(RADIANS(??) - RADIANS(?)) +
          SIN(RADIANS(?)) *
          SIN(RADIANS(??))
        ))
      ) ASC
      `, [point.lat, latCol, lngCol, point.lng, point.lat, latCol]);
        }
        /**
         * ⚠️ WARNING:
         * This will perform a FULL TABLE SCAN if used alone.
         *
         * ALWAYS combine with withinRadius() or other filters.
         *
         * Example:
         *   Property.query()
         *     .apply(s => s.withinRadius({ lat, lng, radiusKm: 5 }))
         *     .apply(s => s.nearestTo({ lat, lng }))
         */
        static distanceFrom(query, lat, lng, latCol = "latitude", lngCol = "longitude") {
            return query.select(db.raw(`ROUND(ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) / 1000, 3) AS distance_km`, [lngCol, latCol, lng, lat]));
        }
    };
}
//# sourceMappingURL=geo_mixin.js.map