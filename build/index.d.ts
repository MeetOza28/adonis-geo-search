/**
 * adonis-geo-search — package entry point
 *
 * Exports:
 *   GeoSearchMixin   — Lucid model mixin (.withinRadius, .nearestTo, .distanceFrom)
 *   PropertySearch   — PropertySearch.search(filters) unified search entry point
 */
export { GeoSearchMixin } from './geo_mixin.js';
export type { GeoPoint, WithinRadiusOptions } from './geo_mixin.js';
export { PropertySearch, PropertySearchValidationError } from './property_search.js';
export type { PropertySearchFilters, PropertySearchOptions, PropertySearchResult } from './property_search.js';
//# sourceMappingURL=index.d.ts.map