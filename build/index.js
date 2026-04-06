/**
 * adonis-geo-search — package entry point
 *
 * Exports:
 *   GeoSearchMixin   — Lucid model mixin (.withinRadius, .nearestTo, .distanceFrom)
 *   PropertySearch   — PropertySearch.search(filters) unified search entry point
 */
//npm run build
// npm pack
export { GeoSearchMixin } from './geo_mixin.js';
export { PropertySearch, PropertySearchValidationError } from './property_search.js';
//# sourceMappingURL=index.js.map