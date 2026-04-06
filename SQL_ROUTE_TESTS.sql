-- ============================================================================
-- 🧪 COMPREHENSIVE SQL TEST QUERIES FOR ALL ROUTES
-- ============================================================================
-- This file contains SQL queries that match each API route's filtering logic
-- Use these to verify your API returns correct results
-- ============================================================================

USE adonis_geo_search;

-- ============================================================================
-- TEST 1: Basic Pagination (No Filters)
-- Route: GET /properties
-- Default: page=1, limit=20
-- ============================================================================

-- Count total published properties
SELECT 
  COUNT(*) as total_properties,
  COUNT(CASE WHEN status='published' THEN 1 END) as published_count,
  COUNT(CASE WHEN deleted_at IS NULL THEN 1 END) as not_deleted_count,
  COUNT(CASE WHEN status='published' AND deleted_at IS NULL THEN 1 END) as expected_total
FROM properties;

-- Get first 20 published properties (sorted by created_at DESC = latest)
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  created_at
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY created_at DESC
LIMIT 20;

-- ============================================================================
-- TEST 2: Pagination (Page 2, Limit 10)
-- Route: GET /properties?page=2&limit=10
-- Expected: Rows 11-20 from the complete result set (OFFSET 10, LIMIT 10)
-- ============================================================================

-- Page 2, limit 10 = OFFSET 10, LIMIT 10
-- Formula: OFFSET = (page - 1) * limit = (2 - 1) * 10 = 10
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY created_at DESC
LIMIT 10 OFFSET 10;

-- ✅ VERIFY: Should return exactly 10 rows (rows 11-20 of sorted results)
-- Different properties than TEST 1 ✓
SELECT COUNT(*) as page_2_count FROM (
  SELECT id FROM properties
  WHERE status = 'published' AND deleted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 10 OFFSET 10
) t;

-- ============================================================================
-- TEST 3: Ward Filter (Single/Multiple)
-- Route: GET /properties?wardIds=2caab498-299d-472b-b4b6-50a42352c8d6,069d83e3-adcd-4396-8450-102ec2d1bc04
-- ============================================================================

-- Count properties by ward
SELECT 
  ward_id,
  COUNT(*) as count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
GROUP BY ward_id
ORDER BY count DESC;

-- Get properties in specific wards
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  ward_id
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND ward_id IN ('2caab498-299d-472b-b4b6-50a42352c8d6', '069d83e3-adcd-4396-8450-102ec2d1bc04')
ORDER BY created_at DESC
LIMIT 20;

-- Count results for verification
SELECT COUNT(*) as ward_filter_count
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND ward_id IN ('2caab498-299d-472b-b4b6-50a42352c8d6', '069d83e3-adcd-4396-8450-102ec2d1bc04');

-- ============================================================================
-- TEST 4: Structure Filter
-- Route: GET /properties?structure=apartment
-- ============================================================================

-- Check available structure values
SELECT DISTINCT structure, COUNT(*) as count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
GROUP BY structure
ORDER BY count DESC;

-- Get apartment properties
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  structure
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND structure = 'apartment'
ORDER BY created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as apartment_count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL AND structure = 'apartment';

-- ============================================================================
-- TEST 5: Layout Filter
-- Route: GET /properties?layout=2LDK
-- ============================================================================

-- Check available layout values
SELECT DISTINCT layout, COUNT(*) as count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
GROUP BY layout
ORDER BY count DESC;

-- Get properties with 2LDK layout
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND layout = '2LDK'
ORDER BY created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as layout_2ldk_count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL AND layout = '2LDK';

-- ============================================================================
-- TEST 6: Bedrooms Filter
-- Route: GET /properties?bedRooms=4
-- ============================================================================

-- Check bedroom distribution
SELECT DISTINCT bed_rooms, COUNT(*) as count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
GROUP BY bed_rooms
ORDER BY bed_rooms;

-- Get properties with 4 bedrooms
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND bed_rooms = 4
ORDER BY created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as bedroom_4_count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL AND bed_rooms = 4;

-- ============================================================================
-- TEST 7: Rent Range Filter
-- Route: GET /properties?minRent=50000&maxRent=150000
-- ============================================================================

-- Check rent distribution
SELECT 
  MIN(rent_amount) as min_rent,
  MAX(rent_amount) as max_rent,
  AVG(rent_amount) as avg_rent,
  MEDIAN(rent_amount) as median_rent
FROM properties
WHERE status = 'published' AND deleted_at IS NULL;

-- Get properties within rent range
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND rent_amount >= 50000
  AND rent_amount <= 150000
ORDER BY created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as rent_range_count
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND rent_amount >= 50000
  AND rent_amount <= 150000;

-- ============================================================================
-- TEST 8: Size (sqm) Range Filter
-- Route: GET /properties?minSize=80&maxSize=150
-- ============================================================================

-- Check size distribution
SELECT 
  MIN(size_sqm) as min_size,
  MAX(size_sqm) as max_size,
  AVG(size_sqm) as avg_size
FROM properties
WHERE status = 'published' AND deleted_at IS NULL;

-- Get properties within size range
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, size_sqm, latitude, longitude
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND size_sqm >= 80
  AND size_sqm <= 150
ORDER BY created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as size_range_count
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND size_sqm >= 80
  AND size_sqm <= 150;

-- ============================================================================
-- TEST 9: Rating Filter
-- Route: GET /properties?ratingMin=4
-- ============================================================================

-- Check rating distribution
SELECT 
  DISTINCT avg_rating,
  COUNT(*) as count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL AND avg_rating IS NOT NULL
GROUP BY avg_rating
ORDER BY avg_rating DESC;

-- Get properties with rating >= 4
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND avg_rating >= 4
ORDER BY avg_rating DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as high_rating_count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL AND avg_rating >= 4;

-- ============================================================================
-- TEST 10: FULLTEXT Features Filter (Most Important!)
-- Route: GET /properties?features=bicycle_parking,floor_heating
-- Pre-filtering must happen first!
-- ============================================================================

-- Check if features_text column has data
SELECT 
  COUNT(DISTINCT features_text) as unique_features,
  COUNT(CASE WHEN features_text IS NOT NULL THEN 1 END) as with_features,
  COUNT(CASE WHEN features_text IS NULL THEN 1 END) as without_features
FROM properties;

-- Count properties matching features (boolean search: OR logic)
SELECT COUNT(*) as features_match_count
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND MATCH(features_text) AGAINST('bicycle_parking floor_heating' IN BOOLEAN MODE);

-- Get properties with features (use pre-filter index!)
-- This query MUST use idx_features_prefilter for pre-filtering first
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  features_text
FROM properties FORCE INDEX (idx_features_prefilter)
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND MATCH(features_text) AGAINST('bicycle_parking floor_heating' IN BOOLEAN MODE)
ORDER BY created_at DESC
LIMIT 20;

-- Performance check: see if index is being used
EXPLAIN SELECT 
  id, name, slug, rent_amount
FROM properties FORCE INDEX (idx_features_prefilter)
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND MATCH(features_text) AGAINST('bicycle_parking floor_heating' IN BOOLEAN MODE)
ORDER BY created_at DESC
LIMIT 20;

-- ============================================================================
-- TEST 11: Sort by Rent (Ascending & Descending)
-- Route 1: GET /properties?sortBy=rent_asc
-- Route 2: GET /properties?sortBy=rent_desc
-- ============================================================================

-- Sort by rent ascending (cheapest first)
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY rent_amount ASC
LIMIT 20;

-- Sort by rent descending (most expensive first)
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY rent_amount DESC
LIMIT 20;

-- ============================================================================
-- TEST 12: Sort by Views
-- Route: GET /properties?sortBy=views_desc
-- ============================================================================

SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY view_count DESC
LIMIT 20;

-- ============================================================================
-- TEST 13: Sort by Rating
-- Route: GET /properties?sortBy=rating_desc
-- ============================================================================

SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND avg_rating IS NOT NULL
ORDER BY avg_rating DESC
LIMIT 20;

-- ============================================================================
-- TEST 14: Sort by Favorites/Likes
-- Route: GET /properties?sortBy=likes_desc
-- ============================================================================

SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  favorites_count
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY favorites_count DESC, view_count DESC
LIMIT 20;

-- ============================================================================
-- TEST 15: Sort by Latest
-- Route: GET /properties?sortBy=latest
-- ============================================================================

SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  created_at
FROM properties
WHERE status = 'published' AND deleted_at IS NULL
ORDER BY created_at DESC
LIMIT 20;

-- ============================================================================
-- TEST 16: Geographic Search (Lat/Lng with Radius)
-- Route: GET /properties?lat=35.6&lng=139.7&radiusKm=5&sortBy=distance
-- Note: sortBy=distance means sorted by created_at (distance sorting in app)
-- ============================================================================

-- Check if geographic data exists
SELECT 
  COUNT(*) as total,
  COUNT(CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN 1 END) as with_geo
FROM properties
WHERE status = 'published' AND deleted_at IS NULL;

-- Bounding box calculation for 35.6, 139.7 with 5km radius
-- Formula: latDelta = radiusKm / 111 (1 degree latitude ≈ 111 km)
--          lngDelta = radiusKm / (111 * cos(lat)) 
-- For lat=35.6°, cos(35.6°) ≈ 0.815
-- latDelta ≈ 5 / 111 ≈ 0.045
-- lngDelta ≈ 5 / (111 * 0.815) ≈ 0.055

-- Get properties within geographic radius (using bounding box + ST_Distance_Sphere)
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  ROUND(ST_Distance_Sphere(POINT(longitude, latitude), POINT(139.7, 35.6)) / 1000, 3) as distance_km
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND latitude IS NOT NULL
  AND longitude IS NOT NULL
  AND latitude BETWEEN (35.6 - 0.045) AND (35.6 + 0.045)
  AND longitude BETWEEN (139.7 - 0.055) AND (139.7 + 0.055)
  AND ST_Distance_Sphere(POINT(longitude, latitude), POINT(139.7, 35.6)) <= 5000
ORDER BY created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as geo_radius_count
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND latitude IS NOT NULL
  AND longitude IS NOT NULL
  AND latitude BETWEEN (35.6 - 0.045) AND (35.6 + 0.045)
  AND longitude BETWEEN (139.7 - 0.055) AND (139.7 + 0.055)
  AND ST_Distance_Sphere(POINT(longitude, latitude), POINT(139.7, 35.6)) <= 5000;

-- ============================================================================
-- TEST 17: Train Station Filter (Single Station)
-- Route: GET /properties?stationIds=fe119c2f-aa76-4872-992b-346eb4644b0d
-- ============================================================================

-- Check if train stations exist
SELECT 
  ps.property_id,
  COUNT(*) as station_count
FROM property_train_stations ps
LIMIT 10;

-- Check specific station
SELECT 
  id, name, latitude, longitude
FROM train_stations
WHERE id = 'fe119c2f-aa76-4872-992b-346eb4644b0d';

-- Get properties near specific station (using junction table)
SELECT 
  p.id, p.name, p.slug, p.rent_amount AS rentAmount, p.view_count AS viewCount, 
  p.avg_rating AS rating, p.layout, p.bed_rooms AS bedRooms, p.latitude, p.longitude
FROM properties p
INNER JOIN property_train_stations pts ON pts.property_id = p.id
WHERE p.status = 'published' 
  AND p.deleted_at IS NULL
  AND pts.station_id = 'fe119c2f-aa76-4872-992b-346eb4644b0d'
ORDER BY p.created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(DISTINCT p.id) as station_filter_count
FROM properties p
INNER JOIN property_train_stations pts ON pts.property_id = p.id
WHERE p.status = 'published' 
  AND p.deleted_at IS NULL
  AND pts.station_id = 'fe119c2f-aa76-4872-992b-346eb4644b0d';

-- ============================================================================
-- TEST 18: Train Station with Radius Filter
-- Route: GET /properties?stationIds=fe119c2f-aa76-4872-992b-346eb4644b0d&stationRadiusKm=5
-- ============================================================================

-- First get station coordinates
SELECT id, name, latitude, longitude
FROM train_stations
WHERE id = 'fe119c2f-aa76-4872-992b-346eb4644b0d';

-- Get properties within 5km of station (using station's coordinates)
-- Station coordinates: assume we got them from above query
-- For example: lat=35.65, lng=139.71

SELECT 
  p.id, p.name, p.slug, p.rent_amount AS rentAmount, p.view_count AS viewCount, 
  p.avg_rating AS rating, p.layout, p.bed_rooms AS bedRooms, p.latitude, p.longitude,
  ROUND(ST_Distance_Sphere(POINT(p.longitude, p.latitude), POINT(139.71, 35.65)) / 1000, 3) as distance_km
FROM properties p
WHERE p.status = 'published' 
  AND p.deleted_at IS NULL
  AND p.latitude IS NOT NULL
  AND p.longitude IS NOT NULL
  AND p.latitude BETWEEN (35.65 - 0.045) AND (35.65 + 0.045)
  AND p.longitude BETWEEN (139.71 - 0.055) AND (139.71 + 0.055)
  AND ST_Distance_Sphere(POINT(p.longitude, p.latitude), POINT(139.71, 35.65)) <= 5000
ORDER BY p.created_at DESC
LIMIT 20;

-- Count results
SELECT COUNT(*) as station_radius_count
FROM properties p
WHERE p.status = 'published' 
  AND p.deleted_at IS NULL
  AND p.latitude IS NOT NULL
  AND p.longitude IS NOT NULL
  AND p.latitude BETWEEN (35.65 - 0.045) AND (35.65 + 0.045)
  AND p.longitude BETWEEN (139.71 - 0.055) AND (139.71 + 0.055)
  AND ST_Distance_Sphere(POINT(p.longitude, p.latitude), POINT(139.71, 35.65)) <= 5000;

-- ============================================================================
-- TEST 19: Complex Multi-Filter Query
-- Route: GET /properties?minSize=80&maxSize=150&features=bicycle_parking,floor_heating&minRent=50000&maxRent=150000&bedRooms=3&sortBy=rent_asc
-- This tests all filters combined!
-- ============================================================================

-- The complex query with ALL filters
SELECT 
  id, name, slug, rent_amount AS rentAmount, view_count AS viewCount, 
  avg_rating AS rating, layout, bed_rooms AS bedRooms, latitude, longitude,
  size_sqm, features_text
FROM properties FORCE INDEX (idx_features_prefilter)
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND size_sqm >= 80
  AND size_sqm <= 150
  AND rent_amount >= 50000
  AND rent_amount <= 150000
  AND bed_rooms = 3
  AND MATCH(features_text) AGAINST('bicycle_parking floor_heating' IN BOOLEAN MODE)
ORDER BY rent_amount ASC
LIMIT 20;

-- Count results
SELECT COUNT(*) as complex_filter_count
FROM properties
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND size_sqm >= 80
  AND size_sqm <= 150
  AND rent_amount >= 50000
  AND rent_amount <= 150000
  AND bed_rooms = 3
  AND MATCH(features_text) AGAINST('bicycle_parking floor_heating' IN BOOLEAN MODE);

-- ============================================================================
-- VERIFICATION QUERIES - Check these to debug issues
-- ============================================================================

-- Check index usage for features queries
EXPLAIN FORMAT=JSON
SELECT 
  id, name, rent_amount
FROM properties FORCE INDEX (idx_features_prefilter)
WHERE status = 'published' 
  AND deleted_at IS NULL
  AND MATCH(features_text) AGAINST('bicycle_parking' IN BOOLEAN MODE)
LIMIT 20\G

-- Check all available indexes
SELECT 
  TABLE_NAME,
  KEY_NAME,
  COLUMN_NAME,
  SEQ_IN_INDEX,
  INDEX_TYPE
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_NAME = 'properties'
ORDER BY KEY_NAME, SEQ_IN_INDEX;

-- Check data consistency
SELECT 
  COUNT(*) as total_rows,
  COUNT(DISTINCT id) as unique_ids,
  COUNT(CASE WHEN status='published' THEN 1 END) as published,
  COUNT(CASE WHEN deleted_at IS NULL THEN 1 END) as not_deleted,
  COUNT(CASE WHEN status='published' AND deleted_at IS NULL THEN 1 END) as active
FROM properties;

-- Check for NULL values in critical columns
SELECT 
  COUNT(CASE WHEN id IS NULL THEN 1 END) as null_id,
  COUNT(CASE WHEN name IS NULL THEN 1 END) as null_name,
  COUNT(CASE WHEN status IS NULL THEN 1 END) as null_status,
  COUNT(CASE WHEN deleted_at IS NOT NULL AND deleted_at > NOW() THEN 1 END) as future_deleted_at,
  COUNT(CASE WHEN latitude IS NULL OR longitude IS NULL THEN 1 END) as missing_geo,
  COUNT(CASE WHEN features_text IS NULL THEN 1 END) as null_features
FROM properties;

-- ============================================================================
-- PERFORMANCE MONITORING - Run these to check query performance
-- ============================================================================

-- Slow query log check (if enabled)
SELECT * FROM mysql.slow_log LIMIT 10;

-- Current queries
SHOW PROCESSLIST;

-- Index statistics
SELECT 
  OBJECT_NAME,
  COUNT_READ,
  COUNT_WRITE,
  COUNT_DELETE,
  COUNT_UPDATE,
  COUNT_INSERT
FROM INFORMATION_SCHEMA.TABLE_IO_WAITS_SUMMARY_BY_INDEX_NAME
WHERE OBJECT_SCHEMA = 'adonis_geo_search' 
  AND OBJECT_NAME = 'properties'
ORDER BY COUNT_READ DESC;

-- ============================================================================
-- END OF TEST QUERIES
-- ============================================================================
