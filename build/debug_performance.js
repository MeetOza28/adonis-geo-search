/**
 * Performance Debug Utility
 * Add this to your route handler to measure and log query performance
 */
import db from "@adonisjs/lucid/services/db";
export async function debugPropertySearch(PropertySearchClass, filters, options) {
    const startTotal = Date.now();
    // 1. Log the incoming filters
    console.log("🔍 Search filters:", JSON.stringify(filters, null, 2));
    // 2. Log the raw SQL before execution
    db.from("properties")
        .whereNull("deleted_at")
        .where("status", "published");
    console.log("📝 Query structure logged");
    // 3. Execute search with timing
    const startSearch = Date.now();
    const results = await PropertySearchClass.search(filters, {
        ...options,
        includeDistance: true,
    });
    const searchDuration = Date.now() - startSearch;
    // 4. Log results
    console.log(`✅ Search completed in ${searchDuration}ms`);
    console.log(`📊 Results: ${results.rows.length} rows | Total: ${results.total}`);
    // 5. Analyze distance calculations
    if (filters.lat && filters.lng) {
        const distances = results.rows.map((r) => r.distance_km);
        const minDist = Math.min(...distances);
        const maxDist = Math.max(...distances);
        const avgDist = (distances.reduce((a, b) => a + b, 0) / distances.length).toFixed(2);
        console.log("📍 Distance Analysis:");
        console.log(`   Min: ${minDist}km | Max: ${maxDist}km | Avg: ${avgDist}km`);
    }
    // 6. Database statistics
    try {
        const dbName = "your_database_name"; // Replace with your DB name
        const stats = await db
            .query()
            .from("information_schema.statistics")
            .where("table_name", "properties")
            .where("table_schema", dbName);
        console.log(`📑 Active indexes: ${stats.length}`);
        stats.forEach((idx) => {
            console.log(`   - ${idx.index_name} (${idx.column_name})`);
        });
    }
    catch (err) {
        // Silently fail if unable to query schema
    }
    const totalDuration = Date.now() - startTotal;
    console.log(`⏱️  Total duration: ${totalDuration}ms`);
    return {
        results,
        timing: {
            searchMs: searchDuration,
            totalMs: totalDuration,
        },
    };
}
/**
 * Enable slow query logging in MySQL
 * Add this to your application bootstrap
 */
export async function enableSlowQueryLogging(thresholdMs = 1000) {
    try {
        await db.rawQuery("SET GLOBAL slow_query_log = 'ON'");
        await db.rawQuery(`SET GLOBAL long_query_time = ${thresholdMs / 1000}`);
        console.log(`✅ Slow query logging enabled (threshold: ${thresholdMs}ms)`);
    }
    catch (err) {
        console.warn("⚠️ Could not enable slow query logging:", err);
    }
}
/**
 * Check if indexes exist and are being used
 */
export async function verifyIndexes(dbName) {
    try {
        const indexes = await db
            .query()
            .from("information_schema.statistics")
            .where("table_name", "properties")
            .where("table_schema", dbName)
            .select("index_name", "column_name", "seq_in_index");
        console.log("📋 Current indexes on properties table:");
        const indexGroups = {};
        indexes.forEach((idx) => {
            if (!indexGroups[idx.index_name]) {
                indexGroups[idx.index_name] = [];
            }
            indexGroups[idx.index_name].push(idx.column_name);
        });
        Object.entries(indexGroups).forEach(([name, columns]) => {
            console.log(`   ${name}: (${columns.join(", ")})`);
        });
        // Check for CRITICAL indexes
        const criticalIndexes = [
            "idx_geo_spatial",
            "idx_composite_filter",
            "idx_bounding_box",
            "idx_features_fulltext",
        ];
        console.log("\n🔍 Critical indexes:");
        criticalIndexes.forEach((idx) => {
            const exists = Object.keys(indexGroups).includes(idx);
            console.log(`   ${exists ? "✅" : "❌"} ${idx}`);
        });
        return indexGroups;
    }
    catch (err) {
        console.error("Error checking indexes:", err);
        return {};
    }
}
/**
 * Analyze table statistics
 */
export async function analyzeTableStats(dbName) {
    try {
        console.log("\n📊 Running table analysis...");
        await db.rawQuery("ANALYZE TABLE properties");
        const stats = await db
            .query()
            .from("information_schema.tables")
            .where("table_name", "properties")
            .where("table_schema", dbName);
        if (stats.length > 0) {
            const table = stats[0];
            console.log(`   Total rows: ${table.table_rows}`);
            console.log(`   Data size: ${(table.data_length / 1024 / 1024).toFixed(2)} MB`);
            console.log(`   Index size: ${(table.index_length / 1024 / 1024).toFixed(2)} MB`);
        }
    }
    catch (err) {
        console.error("Error analyzing table:", err);
    }
}
//# sourceMappingURL=debug_performance.js.map