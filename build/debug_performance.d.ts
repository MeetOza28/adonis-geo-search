/**
 * Performance Debug Utility
 * Add this to your route handler to measure and log query performance
 */
import type { PropertySearch } from "./property_search.js";
export declare function debugPropertySearch(PropertySearchClass: typeof PropertySearch, filters: any, options: any): Promise<{
    results: import("./property_search.js").PropertySearchResult;
    timing: {
        searchMs: number;
        totalMs: number;
    };
}>;
/**
 * Enable slow query logging in MySQL
 * Add this to your application bootstrap
 */
export declare function enableSlowQueryLogging(thresholdMs?: number): Promise<void>;
/**
 * Check if indexes exist and are being used
 */
export declare function verifyIndexes(dbName: string): Promise<{
    [key: string]: string[];
}>;
/**
 * Analyze table statistics
 */
export declare function analyzeTableStats(dbName: string): Promise<void>;
//# sourceMappingURL=debug_performance.d.ts.map