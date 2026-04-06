import db from "@adonisjs/lucid/services/db";
export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface WithinRadiusOptions extends GeoPoint {
  radiusKm: number;
  latCol?: string;
  lngCol?: string;
}


export function buildBoundingBox(lat: number, lng: number, radiusKm: number) {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.0001);
  const lngDelta = radiusKm / (111.32 * cosLat);
  return { latDelta, lngDelta };
}

type Constructor<T = {}> = new (...args: any[]) => T;

export function GeoSearchMixin<TBase extends Constructor>(Base: TBase) {
  return class extends Base {
    constructor(...args: any[]) {
      super(...args);
    }

    static withinRadius(query: any, options: any) {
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
    }

  static nearestTo(query: any, point: any) {
  if (typeof point.lat !== 'number' || typeof point.lng !== 'number') {
    throw new Error('nearestTo requires valid lat/lng')
  }

  const latCol = point.latCol ?? "latitude"
  const lngCol = point.lngCol ?? "longitude"

  const { latDelta, lngDelta } = buildBoundingBox(point.lat, point.lng, 50)

  return query
    .whereBetween(latCol, [point.lat - latDelta, point.lat + latDelta])
    .whereBetween(lngCol, [point.lng - lngDelta, point.lng + lngDelta])
    .orderByRaw(
      `
      6371 * ACOS(
        LEAST(1, GREATEST(-1,
          COS(RADIANS(?)) *
          COS(RADIANS(??)) *
          COS(RADIANS(??) - RADIANS(?)) +
          SIN(RADIANS(?)) *
          SIN(RADIANS(??))
        ))
      ) ASC
      `,
      [point.lat, latCol, lngCol, point.lng, point.lat, latCol]
    )
}

    static distanceFrom(
      query: any,
      lat: number,
      lng: number,
      latCol = "latitude",
      lngCol = "longitude",
    ) {
      return query.select(
        db.raw(
          `ROUND(ST_Distance_Sphere(POINT(??, ??), POINT(?, ?)) / 1000, 3) AS distance_km`,
          [lngCol, latCol, lng, lat],
        ),
      );
    }
  };
}
