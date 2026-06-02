-- ============================================================================
-- Hotel OMS — 002_seed_data.sql
-- ----------------------------------------------------------------------------
-- Seed data for development and a fresh install.
--
-- Seeds:
--   * 4 stations: Indian, Chinese, Tandoor, Continental
--   * 12 menu items spread across all 4 stations
--   * 20 tables (numbers 1-20), all 'free'
--
-- Prices are INTEGER paise (e.g. ₹220.00 -> 22000 paise), matching the
-- menu_items.price column. Each value below is <rupees> * 100.
--
-- Run order: run 001_initial_schema.sql first, then this file.
-- Re-running this file will create duplicates — it is intended for a fresh DB.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Stations (4)
-- ----------------------------------------------------------------------------
INSERT INTO stations (name) VALUES
    ('Indian'),
    ('Chinese'),
    ('Tandoor'),
    ('Continental');

-- ----------------------------------------------------------------------------
-- Menu items (12 — 3 per station)
-- ----------------------------------------------------------------------------
-- station_id is looked up by name so this stays correct regardless of the
-- SERIAL values assigned above. Prices are in paise (rupees * 100).
-- ----------------------------------------------------------------------------

-- Indian station
INSERT INTO menu_items (name, description, price, category, station_id, available) VALUES
    ('Dal Makhani',      'Slow-cooked black lentils in a rich, creamy tomato gravy', 22000, 'Mains',   (SELECT id FROM stations WHERE name = 'Indian'), TRUE),
    ('Paneer Butter Masala', 'Cottage cheese cubes in a buttery tomato-cashew sauce', 26000, 'Mains',   (SELECT id FROM stations WHERE name = 'Indian'), TRUE),
    ('Mango Lassi',      'Chilled sweet yogurt drink blended with ripe mango',       12000, 'Drinks',  (SELECT id FROM stations WHERE name = 'Indian'), TRUE);

-- Chinese station
INSERT INTO menu_items (name, description, price, category, station_id, available) VALUES
    ('Hakka Noodles',    'Stir-fried noodles tossed with vegetables and soy',        24000, 'Mains',     (SELECT id FROM stations WHERE name = 'Chinese'), TRUE),
    ('Kung Pao Chicken', 'Diced chicken wok-tossed with peanuts and dried chillies', 32000, 'Mains',     (SELECT id FROM stations WHERE name = 'Chinese'), TRUE),
    ('Veg Spring Rolls', 'Crisp rolls stuffed with seasoned shredded vegetables',    18000, 'Starters',  (SELECT id FROM stations WHERE name = 'Chinese'), TRUE);

-- Tandoor station
INSERT INTO menu_items (name, description, price, category, station_id, available) VALUES
    ('Paneer Tikka',     'Marinated cottage cheese chargrilled in the tandoor',      28000, 'Starters',  (SELECT id FROM stations WHERE name = 'Tandoor'), TRUE),
    ('Chicken Tikka',    'Boneless chicken in spiced yogurt, chargrilled',           35000, 'Starters',  (SELECT id FROM stations WHERE name = 'Tandoor'), TRUE),
    ('Butter Naan',      'Soft leavened flatbread brushed with butter',               6000, 'Mains',     (SELECT id FROM stations WHERE name = 'Tandoor'), TRUE);

-- Continental station
INSERT INTO menu_items (name, description, price, category, station_id, available) VALUES
    ('Grilled Fish',     'Fillet of fish grilled with herbs and lemon butter',       42000, 'Mains',     (SELECT id FROM stations WHERE name = 'Continental'), TRUE),
    ('Caesar Salad',     'Crisp romaine, croutons, parmesan and Caesar dressing',    22000, 'Starters',  (SELECT id FROM stations WHERE name = 'Continental'), TRUE),
    ('Chocolate Brownie','Warm fudgy brownie served with a scoop of vanilla',        16000, 'Desserts',  (SELECT id FROM stations WHERE name = 'Continental'), TRUE);

-- ----------------------------------------------------------------------------
-- Tables (20 — numbers 1 through 20, all free)
-- ----------------------------------------------------------------------------
-- generate_series fills numbers 1..20; status defaults to 'free'.
-- ----------------------------------------------------------------------------
INSERT INTO tables (number)
SELECT generate_series(1, 20);
