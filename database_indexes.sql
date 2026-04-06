-- ============================================================
-- CRITICAL: Run this on your MySQL database FIRST
-- ============================================================

-- ✅ 1. CREATE GEOMETRY COLUMN (if not exists)
-- This is ESSENTIAL for spatial indexing
ALTER TABLE properties ADD COLUMN IF NOT EXISTS geometry_point POINT 
  GENERATED ALWAYS AS (POINT(longitude, latitude)) STORED;

-- ✅ 2. SPATIAL INDEX (CRITICAL FOR GEO QUERIES)
ALTER TABLE properties ADD SPATIAL INDEX idx_geo_spatial (geometry_point);

-- ✅ 3. COMPOSITE INDEX for filtering
ALTER TABLE properties ADD INDEX IF NOT EXISTS idx_composite_filter (
  deleted_at,
  status,
  rent_amount,
  size_sqm,
  bed_rooms
);

-- ✅ 4. BOUNDING BOX INDEX (secondary for lat/lng queries)
ALTER TABLE properties ADD INDEX IF NOT EXISTS idx_bounding_box (
  latitude,
  longitude
);

-- ✅ 5. FULLTEXT for features
ALTER TABLE properties ADD FULLTEXT INDEX IF NOT EXISTS idx_features_fulltext (
  features_text
);

-- ✅ 6. Ward filter
ALTER TABLE properties ADD INDEX IF NOT EXISTS idx_ward_id (ward_id);

-- ✅ 7. Sorting index
ALTER TABLE properties ADD INDEX IF NOT EXISTS idx_created_at (created_at);

-- ============================================================
-- VERIFY INDEXES WERE CREATED
-- ============================================================
SHOW INDEXES FROM properties;

-- ============================================================
-- TEST: Run this query to check performance
-- Should return in < 1 second
-- ============================================================
-- EXPLAIN SELECT 
--   id, name, latitude, longitude,
--   ROUND(
--     ST_Distance_Sphere(
--       POINT(longitude, latitude),
--       POINT(139.7844250, 35.6427790)
--     ) / 1000,
--     3
--   ) AS distance_km
-- FROM properties
-- WHERE deleted_at IS NULL
--   AND status = 'published'
--   AND latitude BETWEEN 35.5427790 AND 35.7427790
--   AND longitude BETWEEN 139.6844250 AND 139.8844250
--   AND ST_Distance_Sphere(
--     POINT(longitude, latitude),
--     POINT(139.7844250, 35.6427790)
--   ) <= 5000
-- ORDER BY distance_km ASC
-- LIMIT 20;

-- ============================================================
-- QUERY STATISTICS
-- ============================================================
-- Check total rows
SELECT COUNT(*) as total_properties FROM properties;

-- Check indexed vs non-indexed distribution
SELECT 
  status, 
  COUNT(*) as count 
FROM properties 
WHERE deleted_at IS NULL 
GROUP BY status;
