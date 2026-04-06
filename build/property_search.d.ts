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
export type SortBy = "rent_asc" | "rent_desc" | "views_desc" | "rating_desc" | "likes_desc" | "latest" | "distance";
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
export declare class PropertySearchValidationError extends Error {
    readonly field: string;
    constructor(message: string, field: string);
}
export declare class PropertySearch {
    private static modelConfig;
    static configure(config: GeoSearchModelConfig): void;
    private static getConfig;
    static search(rawFilters?: PropertySearchFilters, options?: PropertySearchOptions): Promise<PropertySearchResult>;
    private static searchByFeaturesOnly;
    /**
     * Validate and sanitize all filter inputs.
     * Throws PropertySearchValidationError for truly invalid values.
     * Silently clamps out-of-range numbers (radius, etc.).
     */
    private static validate;
    private static resolveStationGeo;
    private static buildBaseQuery;
    private static applySorting;
}
//# sourceMappingURL=property_search.d.ts.map