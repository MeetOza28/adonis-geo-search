export interface GeoPoint {
    lat: number;
    lng: number;
}
export interface WithinRadiusOptions extends GeoPoint {
    /** Search radius in kilometres. Must be > 0. Hard-capped at 50 km. */
    radiusKm: number;
    /** Override latitude column name. Default: 'latitude' */
    latCol?: string;
    /** Override longitude column name. Default: 'longitude' */
    lngCol?: string;
}
export declare function buildBoundingBox(lat: number, lng: number, radiusKm: number): {
    latDelta: number;
    lngDelta: number;
};
type Constructor<T = {}> = new (...args: any[]) => T;
export declare function GeoSearchMixin<TBase extends Constructor>(Base: TBase): {
    new (...args: any[]): {};
    withinRadius(query: any, options: any): any;
    nearestTo(query: any, point: any): any;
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
    distanceFrom(query: any, lat: number, lng: number, latCol?: string, lngCol?: string): any;
} & TBase;
export {};
//# sourceMappingURL=geo_mixin.d.ts.map