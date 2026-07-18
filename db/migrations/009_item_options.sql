-- ============================================================================
-- Hotel OMS — 009_item_options.sql
-- ----------------------------------------------------------------------------
-- Rebuilds the menu around TAP-TO-CHOOSE option groups and replaces the 008
-- seed entirely. Source of truth: db/migrations/menu.html (the printed cards).
--
-- What this migration does:
--   1. Adds the option-group schema (menu_item_option_groups /
--      menu_item_options) + order_items.unit_price (the price CAPTURED at
--      fire time, so later price/option edits never rewrite an old KOT).
--   2. Wipes ALL previous menu rows and dev/test order history.
--   3. Re-seeds the complete Accordd Premier menu as ONE row per printed menu
--      line. Every in-item choice becomes an option group:
--        * price-carrying VARIANT groups where the choice changes the price
--          ("Dosa — plain 149 / onion 169 / paneer 199"): the option price
--          REPLACES the item base price; the base price is the cheapest
--          variant. At most one priced group per item.
--        * FLAVOUR groups (price NULL) where the price doesn't change
--          ("Dal — tadka / fry / palak").
--      Every group is single-select and mandatory in the waiter app; the
--      waiter types only free-text extras ("less spicy"), never a choice.
--      Exception: "Uttapam / Idli / Medu Wada / Upma" stay separate items —
--      they are standalone dishes sharing one printed line, not variants.
--
-- ⚠️  DESTRUCTIVE, BY DESIGN (same contract as 008): wipes order history and
-- the whole menu. Run BEFORE real service begins. Re-running after real
-- orders exist fails on the RESTRICT constraint — that is a safety feature.
--
-- Conventions: prices INTEGER paise (₹199 → 19900). Stations must already
-- exist (001/008): Indian, Chinese, Tandoor, Continental, South Indian.
-- Run order: after 001..008.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Option-group schema
-- ----------------------------------------------------------------------------
-- A named, single-select, mandatory group of choices for one menu item,
-- e.g. Dosa → 'Variant', Pasta → 'Pasta' + 'Sauce'.
CREATE TABLE menu_item_option_groups (
    id            SERIAL PRIMARY KEY,
    menu_item_id  INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    position      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_option_groups_menu_item_id ON menu_item_option_groups(menu_item_id);

-- One tappable choice inside a group.
--   * price — INTEGER paise. NULL = the choice does not change the price
--     (flavour). Set = the choice REPLACES the item's base price (variant).
--   * available — soft switch: admin can retire one choice ("no pesto
--     today") without hiding the whole item. Never hard-delete a choice that
--     has been sold — history reads captured prices, but keep it anyway.
CREATE TABLE menu_item_options (
    id         SERIAL PRIMARY KEY,
    group_id   INTEGER NOT NULL REFERENCES menu_item_option_groups(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    price      INTEGER CHECK (price IS NULL OR price >= 0),
    available  BOOLEAN NOT NULL DEFAULT TRUE,
    position   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_options_group_id ON menu_item_options(group_id);

-- The price actually charged per unit, captured when the KOT is fired. Every
-- money read (waiter history, owner, accounts, audit) uses THIS, never the
-- live menu price — an admin repricing a dish can never rewrite an old bill.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS unit_price INTEGER;
UPDATE order_items oi
SET unit_price = m.price
FROM menu_items m
WHERE m.id = oi.menu_item_id AND oi.unit_price IS NULL;

-- ----------------------------------------------------------------------------
-- 2. Wipe dev/test history and the ENTIRE previous menu (008 seed included)
-- ----------------------------------------------------------------------------
-- Sessions cascade to orders → order_items, freeing menu_items (RESTRICT).
DELETE FROM table_sessions;
DELETE FROM kot_counters;
UPDATE tables SET status = 'free';
DELETE FROM menu_items;   -- cascades to option groups/options (none yet)

-- With the table now empty (and the box's fresh install empty anyway), the
-- captured price becomes mandatory for all future rows.
ALTER TABLE order_items ALTER COLUMN unit_price SET NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. The real menu — one row per printed menu line
-- ----------------------------------------------------------------------------
INSERT INTO menu_items (name, description, price, category, station_id, available)
SELECT v.name, v.description, v.price, v.category, s.id, TRUE
FROM (VALUES
  -- ==== BREAKFAST (Daybreak — à la carte) ====================================
  ('Fresh Seasonal Juice',                NULL::text,                                                             19900, 'Breakfast', 'Continental'),
  ('Canned Juice',                        NULL,                                                                   12000, 'Breakfast', 'Continental'),
  ('Choice of Cereals',                   'served with milk',                                                     14900, 'Breakfast', 'Continental'),
  ('Fresh Fruit Platter',                 NULL,                                                                   21000, 'Breakfast', 'Continental'),
  ('Stuffed Tawa Paratha',                'two pieces, served with curd & pickle',                                22500, 'Breakfast', 'Indian'),
  ('Tawa Paratha Plain',                  'two pieces, served with curd & pickle',                                19900, 'Breakfast', 'Indian'),
  ('Poori Bhaji',                         'four pieces of poori, served with curd & pickle',                      19900, 'Breakfast', 'Indian'),
  ('Dosa',                                'with sambhar & coconut chutney',                                       14900, 'Breakfast', 'South Indian'),
  ('Uttapam',                             'served with sambhar & coconut chutney',                                12000, 'Breakfast', 'South Indian'),
  ('Idli',                                'served with sambhar & coconut chutney',                                12000, 'Breakfast', 'South Indian'),
  ('Medu Wada',                           'served with sambhar & coconut chutney',                                12000, 'Breakfast', 'South Indian'),
  ('Upma',                                'served with sambhar & coconut chutney',                                12000, 'Breakfast', 'South Indian'),
  ('Chole Combo',                         'served with lachha onion & pickle',                                    22500, 'Breakfast', 'Indian'),

  -- ==== SANDWICHES (Breads & spreads, veg + non-veg) =========================
  ('Club Sandwich (Veg)',                 NULL,                                                                   26000, 'Sandwiches', 'Continental'),
  ('Veg Sandwich',                        NULL,                                                                   14000, 'Sandwiches', 'Continental'),
  ('Chilli Cheese Toast',                 NULL,                                                                   22500, 'Sandwiches', 'Continental'),
  ('Club Sandwich (Non-Veg)',             NULL,                                                                   24900, 'Sandwiches', 'Continental'),
  ('Chicken Sandwich',                    NULL,                                                                   19900, 'Sandwiches', 'Continental'),

  -- ==== SNACKS (Bites & nibbles, veg + non-veg) ==============================
  ('French Fries',                        NULL,                                                                   24900, 'Snacks', 'Continental'),
  ('Assorted Veg Pakoda',                 NULL,                                                                   25000, 'Snacks', 'Indian'),
  ('Jalapeno Roll',                       NULL,                                                                   38000, 'Snacks', 'Continental'),
  ('Select Your Own Pasta (Veg)',         NULL,                                                                   36000, 'Snacks', 'Continental'),
  ('Chicken Pakoda',                      NULL,                                                                   35900, 'Snacks', 'Indian'),
  ('Chicken Cutlet',                      NULL,                                                                   35900, 'Snacks', 'Continental'),
  ('Eggs to Order',                       NULL,                                                                   15000, 'Snacks', 'Continental'),
  ('Select Your Own Pasta (Chicken)',     'with chicken',                                                         42500, 'Snacks', 'Continental'),

  -- ==== SOUPS (veg + non-veg) ================================================
  ('Choice of Cream Soup',                NULL,                                                                   18000, 'Soups', 'Continental'),
  ('Choice of Veg Soup',                  NULL,                                                                   18000, 'Soups', 'Chinese'),
  ('Sweet Corn Veg Soup',                 NULL,                                                                   18000, 'Soups', 'Chinese'),
  ('Kashmiri Yakhni Shorba',              NULL,                                                                   20500, 'Soups', 'Indian'),
  ('Chicken Sweet Corn Soup',             NULL,                                                                   20500, 'Soups', 'Chinese'),
  ('Chicken Soup',                        NULL,                                                                   20500, 'Soups', 'Chinese'),

  -- ==== SALADS & RAITA (Garden fresh) ========================================
  ('Plain Curd',                          'fresh yogurt',                                                         17500, 'Salads & Raita', 'Indian'),
  ('Raita',                               NULL,                                                                   18500, 'Salads & Raita', 'Indian'),
  ('Fresh Green Salad',                   NULL,                                                                   14900, 'Salads & Raita', 'Indian'),
  ('Kachumber Salad',                     NULL,                                                                   12000, 'Salads & Raita', 'Indian'),
  ('Chicken Tikka Salad',                 NULL,                                                                   35900, 'Salads & Raita', 'Tandoor'),

  -- ==== TANDOORI VEG (From the tandoor) ======================================
  ('Paneer Tikka',                        NULL,                                                                   38000, 'Tandoori Veg', 'Tandoor'),
  ('Paneer Laziz Tikka',                  NULL,                                                                   38000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Momos',                      'tandoori dim sum',                                                     26500, 'Tandoori Veg', 'Tandoor'),
  ('Cottage Cheese / Corn Kebab',         NULL,                                                                   37500, 'Tandoori Veg', 'Tandoor'),
  ('Sunhari Khasta Kebab',                NULL,                                                                   35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Veg Platter',                NULL,                                                                   82000, 'Tandoori Veg', 'Tandoor'),
  ('Hara Bhara Kebab',                    NULL,                                                                   35000, 'Tandoori Veg', 'Tandoor'),
  ('Dahi Ka Kebab',                       NULL,                                                                   35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Se',                         NULL,                                                                   35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Mushroom',                   NULL,                                                                   40000, 'Tandoori Veg', 'Tandoor'),

  -- ==== CHINESE VEG (The Orient) =============================================
  ('Corn / Paneer (Lovely / Sauté)',      'wok-tossed',                                                           35000, 'Chinese Veg', 'Chinese'),
  ('Manchurian',                          NULL,                                                                   31000, 'Chinese Veg', 'Chinese'),
  ('Chilli',                              NULL,                                                                   32000, 'Chinese Veg', 'Chinese'),
  ('Chinese Bhel',                        NULL,                                                                   31000, 'Chinese Veg', 'Chinese'),
  ('Salt & Pepper',                       NULL,                                                                   35000, 'Chinese Veg', 'Chinese'),
  ('Veg Spring Roll',                     NULL,                                                                   32900, 'Chinese Veg', 'Chinese'),
  ('Dragon Potato',                       NULL,                                                                   34900, 'Chinese Veg', 'Chinese'),
  ('Crispy Veg / Veg Salt & Pepper',      NULL,                                                                   32500, 'Chinese Veg', 'Chinese'),
  ('Veg Singapore Noodles',               NULL,                                                                   32000, 'Chinese Veg', 'Chinese'),
  ('American Chopsuey',                   NULL,                                                                   37900, 'Chinese Veg', 'Chinese'),
  ('Vegetable of Your Choice (Gravy)',    NULL,                                                                   38000, 'Chinese Veg', 'Chinese'),
  ('Veg Hakka Noodles',                   NULL,                                                                   29900, 'Chinese Veg', 'Chinese'),
  ('Veg Triple Schezwan Fried Rice',      'three-layered rice & noodles with manchurian balls',                   36900, 'Chinese Veg', 'Chinese'),
  ('Veg Fried Rice',                      NULL,                                                                   32000, 'Chinese Veg', 'Chinese'),

  -- ==== CONTINENTAL & SIZZLERS (veg + non-veg) ===============================
  ('Veg Au Gratin',                       'assorted vegetables in white sauce, gratinated',                       39900, 'Continental & Sizzlers', 'Continental'),
  ('Cottage Cheese Steak',                'marinated in mustard sauce with rice & vegetables',                    42500, 'Continental & Sizzlers', 'Continental'),
  ('Veg Lasagna',                         'mixed vegetables, tomato concasse & cream spinach',                    42500, 'Continental & Sizzlers', 'Continental'),
  ('Cottage Cheese Sizzler',              'paneer pattie with butter rice & sautéed vegetables',                  42500, 'Continental & Sizzlers', 'Continental'),
  ('Veg Pattie Sizzler',                  'grilled pattie, babycorn fritters, mushroom & spinach-stuffed rice',   42500, 'Continental & Sizzlers', 'Continental'),
  ('Chicken Schezwan Sizzler',            NULL,                                                                   44900, 'Continental & Sizzlers', 'Continental'),
  ('Fried Chicken',                       NULL,                                                                   44900, 'Continental & Sizzlers', 'Continental'),
  ('Roast Chicken',                       NULL,                                                                   44900, 'Continental & Sizzlers', 'Continental'),
  ('Grilled Chicken',                     NULL,                                                                   44900, 'Continental & Sizzlers', 'Continental'),
  ('Grilled Fish',                        NULL,                                                                   42000, 'Continental & Sizzlers', 'Continental'),
  ('Fish Finger',                         NULL,                                                                   42000, 'Continental & Sizzlers', 'Continental'),

  -- ==== PANEER MAINS (Swad paneer ka) ========================================
  ('Paneer Aap Ki Pasand',                NULL,                                                                   41000, 'Paneer Mains', 'Indian'),
  ('Paneer Patiala',                      NULL,                                                                   41000, 'Paneer Mains', 'Indian'),
  ('Kaju Curry',                          NULL,                                                                   42500, 'Paneer Mains', 'Indian'),
  ('Paneer Shahi Sona',                   NULL,                                                                   41000, 'Paneer Mains', 'Indian'),
  ('Methi Mutter Malai',                  NULL,                                                                   39900, 'Paneer Mains', 'Indian'),
  ('Malai Kofta Curry',                   NULL,                                                                   39900, 'Paneer Mains', 'Indian'),

  -- ==== VEG MAINS (Subji ki bahar) ===========================================
  ('Veg Mazedar',                         NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Subz Hyderabadi / Kadhai / Jalfrezi', NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Vegetable Kofta Curry',               NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Corn Methi Masala',                   NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Seasonal Vegetables',                 NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Bhindi',                              NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Aloo',                                NULL,                                                                   32500, 'Veg Mains', 'Indian'),
  ('Palak',                               NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Mirch Tamatar Ka Salan',              NULL,                                                                   39900, 'Veg Mains', 'Indian'),
  ('Pindi Chana',                         NULL,                                                                   35900, 'Veg Mains', 'Indian'),
  ('Dum Aloo Kashmiri',                   NULL,                                                                   39500, 'Veg Mains', 'Indian'),
  ('Mushroom',                            NULL,                                                                   41000, 'Veg Mains', 'Indian'),

  -- ==== DAL & RICE (Dal aur chawal) ==========================================
  ('Dal',                                 NULL,                                                                   33000, 'Dal & Rice', 'Indian'),
  ('Dal Makhni',                          NULL,                                                                   35000, 'Dal & Rice', 'Indian'),
  ('Steamed Rice',                        NULL,                                                                   25900, 'Dal & Rice', 'Indian'),
  ('Curd / Jeera Rice',                   NULL,                                                                   31000, 'Dal & Rice', 'Indian'),
  ('Khichdi',                             NULL,                                                                   32000, 'Dal & Rice', 'Indian'),
  ('Pulao',                               NULL,                                                                   32000, 'Dal & Rice', 'Indian'),
  ('Veg Biryani',                         NULL,                                                                   37500, 'Dal & Rice', 'Indian'),

  -- ==== BREADS (Daawat-e-roti) ===============================================
  ('Naan',                                NULL,                                                                    6500, 'Breads', 'Tandoor'),
  ('Tandoori Roti',                       NULL,                                                                    4500, 'Breads', 'Tandoor'),
  ('Paratha',                             NULL,                                                                    7500, 'Breads', 'Tandoor'),
  ('Masala Kulcha',                       NULL,                                                                    9900, 'Breads', 'Tandoor'),
  ('Tawa Roti',                           NULL,                                                                    4500, 'Breads', 'Indian'),
  ('Missi Roti',                          NULL,                                                                    6000, 'Breads', 'Tandoor'),
  ('Bread Basket',                        'five types of Indian bread',                                           34900, 'Breads', 'Tandoor'),
  ('Papad',                               NULL,                                                                    7500, 'Breads', 'Indian'),
  ('Masala Papad',                        NULL,                                                                   10000, 'Breads', 'Indian'),

  -- ==== DESSERTS (Mithaas) ===================================================
  ('Gulab Jamun',                         NULL,                                                                   12500, 'Desserts', 'Indian'),
  ('Moong Dal Halwa',                     NULL,                                                                   19900, 'Desserts', 'Indian'),
  ('Ice-Cream',                           NULL,                                                                   18000, 'Desserts', 'Continental'),
  ('Natural Ice-Cream',                   NULL,                                                                   24900, 'Desserts', 'Continental'),
  ('Tutti Frutti Ice-Cream',              NULL,                                                                   21000, 'Desserts', 'Continental'),
  ('Sizzling Brownie',                    NULL,                                                                   32000, 'Desserts', 'Continental'),
  ('Sizzling Brownie with Ice-Cream',     NULL,                                                                   36900, 'Desserts', 'Continental'),

  -- ==== BEVERAGES ============================================================
  ('Tea',                                 NULL,                                                                    7000, 'Beverages', 'Continental'),
  ('Coffee',                              NULL,                                                                    9500, 'Beverages', 'Continental'),
  ('Green Tea',                           NULL,                                                                    9500, 'Beverages', 'Continental'),
  ('Packaged Drinking Water',             NULL,                                                                    4000, 'Beverages', 'Continental'),
  ('Buttermilk',                          NULL,                                                                    9000, 'Beverages', 'Indian'),
  ('Aerated Water',                       'soft drinks',                                                           4900, 'Beverages', 'Continental'),
  ('Cold Coffee',                         'with ice-cream',                                                       19900, 'Beverages', 'Continental'),
  ('Fresh Lime Water',                    NULL,                                                                    6000, 'Beverages', 'Continental'),
  ('Fresh Lime Soda',                     NULL,                                                                    9000, 'Beverages', 'Continental'),
  ('Choice of Shakes',                    NULL,                                                                   19900, 'Beverages', 'Continental'),
  ('Lassi',                               NULL,                                                                   14900, 'Beverages', 'Indian'),

  -- ==== TANDOORI NON-VEG (Tandoori starters) =================================
  ('Jhinga Tandoor Se',                   NULL,                                                                   62900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Tikka',                          NULL,                                                                   42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Kali Mirch Tikka',               NULL,                                                                   42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Afghani Tikka',                  NULL,                                                                   44900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Afghani Tangdi',                 'three pieces',                                                         52500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Malai Tikka',                    NULL,                                                                   42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Mahi Tikka',                          NULL,                                                                   42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Tandoori Chicken',                    NULL,                                                                   42000, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Tandoori Dim Sum',               'tandoori chicken momos',                                               39900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Mansahari Tandoori Platter',          NULL,                                                                  104900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Chicken Seekh Kebab',                 NULL,                                                                   42500, 'Tandoori Non-Veg', 'Tandoor'),

  -- ==== CHINESE NON-VEG (Oriental appetizers) ================================
  ('Choice of Jhinga',                    NULL,                                                                   62900, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Pepper Salt',                 NULL,                                                                   41000, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Chilli / Garlic / Schezwan / 65', NULL,                                                               41000, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Lollipop',                    NULL,                                                                   44900, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Spring Roll',                 NULL,                                                                   41000, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Manchurian',                  NULL,                                                                   41000, 'Chinese Non-Veg', 'Chinese'),

  -- ==== NON-VEG MAINS (Signature curries) ====================================
  ('Mutton Rogan Josh',                   NULL,                                                                   54900, 'Non-Veg Mains', 'Indian'),
  ('Bhuna Mutton',                        NULL,                                                                   54900, 'Non-Veg Mains', 'Indian'),
  ('Laal Maas',                           NULL,                                                                   54900, 'Non-Veg Mains', 'Indian'),
  ('Murg Curry Wala',                     NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Kadhai Murg',                         NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Murg Tikka Masala',                   NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Dhaba Murg',                          NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Chicken Butter Masala',               NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Chicken Kassa / Bhuna / Latpat',      NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Chicken Kolhapuri / Hyderabadi',      NULL,                                                                   47500, 'Non-Veg Mains', 'Indian'),
  ('Macher Jhol',                         NULL,                                                                   45900, 'Non-Veg Mains', 'Indian'),
  ('Sarso Bata Macher Jhol',              NULL,                                                                   45900, 'Non-Veg Mains', 'Indian'),

  -- ==== NON-VEG RICE & NOODLES ===============================================
  ('Non-Veg Biryani',                     NULL,                                                                   45000, 'Non-Veg Rice & Noodles', 'Indian'),
  ('Non-Veg Hakka Noodles',               NULL,                                                                   32500, 'Non-Veg Rice & Noodles', 'Chinese'),
  ('Non-Veg Fried Rice',                  NULL,                                                                   35000, 'Non-Veg Rice & Noodles', 'Chinese')
) AS v(name, description, price, category, station)
JOIN stations s ON s.name = v.station;

-- ----------------------------------------------------------------------------
-- 4. Option groups + options (matched by item NAME, never hardcoded ids)
-- ----------------------------------------------------------------------------
-- Columns: item name · group name · group position · option name ·
--          option price (paise, NULL = flavour) · option position.
WITH opt(item, grp, gpos, name, price, pos) AS (
  VALUES
  -- ---- PRICED VARIANT GROUPS (price replaces the base price) ---------------
  ('Dosa',                                'Variant',    0, 'Plain',           14900, 0),
  ('Dosa',                                'Variant',    0, 'Onion',           16900, 1),
  ('Dosa',                                'Variant',    0, 'Paneer',          19900, 2),
  ('Veg Sandwich',                        'Style',      0, 'Plain',           14000, 0),
  ('Veg Sandwich',                        'Style',      0, 'Grilled',         18000, 1),
  ('Chicken Sandwich',                    'Style',      0, 'Plain',           19900, 0),
  ('Chicken Sandwich',                    'Style',      0, 'Grilled',         24900, 1),
  ('Chicken Sandwich',                    'Style',      0, 'Jungle',          27900, 2),
  ('Tandoori Momos',                      'Filling',    0, 'Veg',             26500, 0),
  ('Tandoori Momos',                      'Filling',    0, 'Paneer',          31500, 1),
  ('Tandoori Momos',                      'Filling',    0, 'Corn',            36500, 2),
  ('Corn / Paneer (Lovely / Sauté)',      'Base',       0, 'Corn',            35000, 0),
  ('Corn / Paneer (Lovely / Sauté)',      'Base',       0, 'Paneer',          38000, 1),
  ('Manchurian',                          'Base',       0, 'Veg',             31000, 0),
  ('Manchurian',                          'Base',       0, 'Gobhi',           34900, 1),
  ('Manchurian',                          'Base',       0, 'Paneer',          38000, 2),
  ('Chilli',                              'Base',       0, 'Veg',             32000, 0),
  ('Chilli',                              'Base',       0, 'Paneer',          38000, 1),
  ('Chilli',                              'Base',       0, 'Mushroom',        39900, 2),
  ('Salt & Pepper',                       'Base',       0, 'Corn',            35000, 0),
  ('Salt & Pepper',                       'Base',       0, 'Paneer',          38000, 1),
  ('Veg Fried Rice',                      'Style',      0, 'Plain',           32000, 0),
  ('Veg Fried Rice',                      'Style',      0, 'Schezwan',        35900, 1),
  ('Naan',                                'Type',       0, 'Plain',            6500, 0),
  ('Naan',                                'Type',       0, 'Butter',           7500, 1),
  ('Naan',                                'Type',       0, 'Garlic',           8500, 2),
  ('Naan',                                'Type',       0, 'Cheese',          10500, 3),
  ('Tandoori Roti',                       'Type',       0, 'Plain',            4500, 0),
  ('Tandoori Roti',                       'Type',       0, 'Butter',           5000, 1),
  ('Tawa Roti',                           'Type',       0, 'Plain',            4500, 0),
  ('Tawa Roti',                           'Type',       0, 'Butter',           5000, 1),
  ('Tutti Frutti Ice-Cream',              'Size',       0, 'Small',           21000, 0),
  ('Tutti Frutti Ice-Cream',              'Size',       0, 'Large',           27500, 1),
  ('Tandoori Chicken',                    'Portion',    0, 'Half',            42000, 0),
  ('Tandoori Chicken',                    'Portion',    0, 'Full',            72000, 1),
  ('Non-Veg Biryani',                     'Base',       0, 'Chicken',         45000, 0),
  ('Non-Veg Biryani',                     'Base',       0, 'Mutton',          54900, 1),
  ('Non-Veg Hakka Noodles',               'Base',       0, 'Egg',             32500, 0),
  ('Non-Veg Hakka Noodles',               'Base',       0, 'Chicken',         34900, 1),
  ('Non-Veg Fried Rice',                  'Base',       0, 'Chicken',         35000, 0),
  ('Non-Veg Fried Rice',                  'Base',       0, 'Mutton',          39900, 1),
  ('Non-Veg Fried Rice',                  'Base',       0, 'Mix',             49900, 2),

  -- ---- FLAVOUR GROUPS (same price either way) -------------------------------
  ('Choice of Cereals',                   'Cereal',     0, 'Oats',             NULL, 0),
  ('Choice of Cereals',                   'Cereal',     0, 'Corn',             NULL, 1),
  ('Choice of Cereals',                   'Cereal',     0, 'Chocos',           NULL, 2),
  ('Choice of Cereals',                   'Milk',       1, 'Hot',              NULL, 0),
  ('Choice of Cereals',                   'Milk',       1, 'Cold',             NULL, 1),
  ('Stuffed Tawa Paratha',                'Stuffing',   0, 'Aloo',             NULL, 0),
  ('Stuffed Tawa Paratha',                'Stuffing',   0, 'Gobhi',            NULL, 1),
  ('Stuffed Tawa Paratha',                'Stuffing',   0, 'Muli',             NULL, 2),
  ('Stuffed Tawa Paratha',                'Stuffing',   0, 'Paneer',           NULL, 3),
  ('Chole Combo',                         'Served With', 0, 'Bhatura',         NULL, 0),
  ('Chole Combo',                         'Served With', 0, 'Kulcha',          NULL, 1),
  ('Chole Combo',                         'Served With', 0, 'Rice',            NULL, 2),
  ('Select Your Own Pasta (Veg)',         'Pasta',      0, 'Farfalle',         NULL, 0),
  ('Select Your Own Pasta (Veg)',         'Pasta',      0, 'Spaghetti',        NULL, 1),
  ('Select Your Own Pasta (Veg)',         'Pasta',      0, 'Penne',            NULL, 2),
  ('Select Your Own Pasta (Veg)',         'Pasta',      0, 'Macaroni',         NULL, 3),
  ('Select Your Own Pasta (Veg)',         'Pasta',      0, 'Fusilli',          NULL, 4),
  ('Select Your Own Pasta (Veg)',         'Sauce',      1, 'Napoletana',       NULL, 0),
  ('Select Your Own Pasta (Veg)',         'Sauce',      1, 'Cheese',           NULL, 1),
  ('Select Your Own Pasta (Veg)',         'Sauce',      1, 'Pesto',            NULL, 2),
  ('Select Your Own Pasta (Veg)',         'Sauce',      1, 'Arrabiatta',       NULL, 3),
  ('Select Your Own Pasta (Chicken)',     'Sauce',      0, 'Napoletana',       NULL, 0),
  ('Select Your Own Pasta (Chicken)',     'Sauce',      0, 'Cheese',           NULL, 1),
  ('Select Your Own Pasta (Chicken)',     'Sauce',      0, 'Pesto',            NULL, 2),
  ('Select Your Own Pasta (Chicken)',     'Sauce',      0, 'Arrabiatta',       NULL, 3),
  ('Choice of Cream Soup',                'Flavour',    0, 'Tomato',           NULL, 0),
  ('Choice of Cream Soup',                'Flavour',    0, 'Veg',              NULL, 1),
  ('Choice of Cream Soup',                'Flavour',    0, 'Mushroom',         NULL, 2),
  ('Choice of Cream Soup',                'Flavour',    0, 'Spinach',          NULL, 3),
  ('Choice of Veg Soup',                  'Flavour',    0, 'Manchow',          NULL, 0),
  ('Choice of Veg Soup',                  'Flavour',    0, 'Hot & Sour',       NULL, 1),
  ('Choice of Veg Soup',                  'Flavour',    0, 'Lemon Coriander',  NULL, 2),
  ('Choice of Veg Soup',                  'Flavour',    0, 'Clear',            NULL, 3),
  ('Choice of Veg Soup',                  'Flavour',    0, 'Chilli Lemon',     NULL, 4),
  ('Raita',                               'Type',       0, 'Pudina',           NULL, 0),
  ('Raita',                               'Type',       0, 'Vegetable',        NULL, 1),
  ('Raita',                               'Type',       0, 'Boondi',           NULL, 2),
  ('Raita',                               'Type',       0, 'Pineapple',        NULL, 3),
  ('Paneer Tikka',                        'Style',      0, 'Classic',          NULL, 0),
  ('Paneer Tikka',                        'Style',      0, 'Achari',           NULL, 1),
  ('Paneer Tikka',                        'Style',      0, 'Hariyali',         NULL, 2),
  ('Cottage Cheese / Corn Kebab',         'Kebab',      0, 'Cottage Cheese',   NULL, 0),
  ('Cottage Cheese / Corn Kebab',         'Kebab',      0, 'Corn',             NULL, 1),
  ('Tandoori Se',                         'Choice',     0, 'Gobhi',            NULL, 0),
  ('Tandoori Se',                         'Choice',     0, 'Aloo',             NULL, 1),
  ('Corn / Paneer (Lovely / Sauté)',      'Style',      1, 'Lovely',           NULL, 0),
  ('Corn / Paneer (Lovely / Sauté)',      'Style',      1, 'Sauté',            NULL, 1),
  ('Dragon Potato',                       'Style',      0, 'Veg',              NULL, 0),
  ('Dragon Potato',                       'Style',      0, 'Paneer',           NULL, 1),
  ('Dragon Potato',                       'Style',      0, 'Corn',             NULL, 2),
  ('Crispy Veg / Veg Salt & Pepper',      'Style',      0, 'Crispy Veg',       NULL, 0),
  ('Crispy Veg / Veg Salt & Pepper',      'Style',      0, 'Salt & Pepper',    NULL, 1),
  ('Vegetable of Your Choice (Gravy)',    'Gravy',      0, 'Manchurian',       NULL, 0),
  ('Vegetable of Your Choice (Gravy)',    'Gravy',      0, 'Schezwan',         NULL, 1),
  ('Vegetable of Your Choice (Gravy)',    'Gravy',      0, 'Almond',           NULL, 2),
  ('Vegetable of Your Choice (Gravy)',    'Gravy',      0, 'Chow Chow',        NULL, 3),
  ('Vegetable of Your Choice (Gravy)',    'Gravy',      0, 'Sweet & Sour',     NULL, 4),
  ('Subz Hyderabadi / Kadhai / Jalfrezi', 'Style',      0, 'Hyderabadi',       NULL, 0),
  ('Subz Hyderabadi / Kadhai / Jalfrezi', 'Style',      0, 'Kadhai',           NULL, 1),
  ('Subz Hyderabadi / Kadhai / Jalfrezi', 'Style',      0, 'Jalfrezi',         NULL, 2),
  ('Bhindi',                              'Style',      0, 'Do Pyaza',         NULL, 0),
  ('Bhindi',                              'Style',      0, 'Jaipuri',          NULL, 1),
  ('Aloo',                                'Style',      0, 'Gobhi',            NULL, 0),
  ('Aloo',                                'Style',      0, 'Mutter',           NULL, 1),
  ('Aloo',                                'Style',      0, 'Jeera',            NULL, 2),
  ('Aloo',                                'Style',      0, 'Methi Leaves',     NULL, 3),
  ('Palak',                               'Style',      0, 'Lasooni',          NULL, 0),
  ('Palak',                               'Style',      0, 'Corn',             NULL, 1),
  ('Mushroom',                            'Style',      0, 'Kadhai',           NULL, 0),
  ('Mushroom',                            'Style',      0, 'Do Pyaza',         NULL, 1),
  ('Mushroom',                            'Style',      0, 'Masala',           NULL, 2),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Lababdar',        NULL, 0),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Makhni',          NULL, 1),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Tikka Masala',    NULL, 2),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Kadhai',          NULL, 3),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Mutter',          NULL, 4),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Kolhapuri',       NULL, 5),
  ('Paneer Aap Ki Pasand',                'Preparation', 0, 'Achari',          NULL, 6),
  ('Dal',                                 'Preparation', 0, 'Tadka',           NULL, 0),
  ('Dal',                                 'Preparation', 0, 'Fry',             NULL, 1),
  ('Dal',                                 'Preparation', 0, 'Palak',           NULL, 2),
  ('Curd / Jeera Rice',                   'Type',       0, 'Curd',             NULL, 0),
  ('Curd / Jeera Rice',                   'Type',       0, 'Jeera',            NULL, 1),
  ('Khichdi',                             'Type',       0, 'Veg',              NULL, 0),
  ('Khichdi',                             'Type',       0, 'Dal',              NULL, 1),
  ('Pulao',                               'Type',       0, 'Veg',              NULL, 0),
  ('Pulao',                               'Type',       0, 'Peas',             NULL, 1),
  ('Pulao',                               'Type',       0, 'Mint',             NULL, 2),
  ('Pulao',                               'Type',       0, 'Onion',            NULL, 3),
  ('Pulao',                               'Type',       0, 'Moti',             NULL, 4),
  ('Pulao',                               'Type',       0, 'Kashmiri',         NULL, 5),
  ('Paratha',                             'Type',       0, 'Laccha',           NULL, 0),
  ('Paratha',                             'Type',       0, 'Pudina',           NULL, 1),
  ('Papad',                               'Preparation', 0, 'Roast',           NULL, 0),
  ('Papad',                               'Preparation', 0, 'Fry',             NULL, 1),
  ('Masala Papad',                        'Preparation', 0, 'Roast',           NULL, 0),
  ('Masala Papad',                        'Preparation', 0, 'Fry',             NULL, 1),
  ('Ice-Cream',                           'Type',       0, 'Regular',          NULL, 0),
  ('Ice-Cream',                           'Type',       0, 'Premium',          NULL, 1),
  ('Buttermilk',                          'Taste',      0, 'Salted',           NULL, 0),
  ('Buttermilk',                          'Taste',      0, 'Sweet',            NULL, 1),
  ('Fresh Lime Water',                    'Taste',      0, 'Salted',           NULL, 0),
  ('Fresh Lime Water',                    'Taste',      0, 'Sweet',            NULL, 1),
  ('Fresh Lime Water',                    'Taste',      0, 'Both',             NULL, 2),
  ('Fresh Lime Soda',                     'Taste',      0, 'Salted',           NULL, 0),
  ('Fresh Lime Soda',                     'Taste',      0, 'Sweet',            NULL, 1),
  ('Fresh Lime Soda',                     'Taste',      0, 'Both',             NULL, 2),
  ('Choice of Shakes',                    'Flavour',    0, 'Vanilla',          NULL, 0),
  ('Choice of Shakes',                    'Flavour',    0, 'Strawberry',       NULL, 1),
  ('Choice of Shakes',                    'Flavour',    0, 'Chocolate',        NULL, 2),
  ('Choice of Shakes',                    'Flavour',    0, 'Mango',            NULL, 3),
  ('Lassi',                               'Taste',      0, 'Salted',           NULL, 0),
  ('Lassi',                               'Taste',      0, 'Sweet',            NULL, 1),
  ('Murg Tikka',                          'Style',      0, 'Hariyali',         NULL, 0),
  ('Murg Tikka',                          'Style',      0, 'Peshawari',        NULL, 1),
  ('Mahi Tikka',                          'Style',      0, 'Malai',            NULL, 0),
  ('Mahi Tikka',                          'Style',      0, 'Hariyali',         NULL, 1),
  ('Mahi Tikka',                          'Style',      0, 'Ajwaini',          NULL, 2),
  ('Mahi Tikka',                          'Style',      0, 'Pepper',           NULL, 3),
  ('Chicken Chilli / Garlic / Schezwan / 65', 'Style',  0, 'Chilli',           NULL, 0),
  ('Chicken Chilli / Garlic / Schezwan / 65', 'Style',  0, 'Garlic',           NULL, 1),
  ('Chicken Chilli / Garlic / Schezwan / 65', 'Style',  0, 'Schezwan',         NULL, 2),
  ('Chicken Chilli / Garlic / Schezwan / 65', 'Style',  0, '65',               NULL, 3),
  ('Chicken Kassa / Bhuna / Latpat',      'Style',      0, 'Kassa',            NULL, 0),
  ('Chicken Kassa / Bhuna / Latpat',      'Style',      0, 'Bhuna',            NULL, 1),
  ('Chicken Kassa / Bhuna / Latpat',      'Style',      0, 'Latpat',           NULL, 2),
  ('Chicken Kolhapuri / Hyderabadi',      'Style',      0, 'Kolhapuri',        NULL, 0),
  ('Chicken Kolhapuri / Hyderabadi',      'Style',      0, 'Hyderabadi',       NULL, 1)
),
groups AS (
  INSERT INTO menu_item_option_groups (menu_item_id, name, position)
  SELECT m.id, g.grp, g.gpos
  FROM (SELECT DISTINCT item, grp, gpos FROM opt) g
  JOIN menu_items m ON m.name = g.item
  RETURNING id, menu_item_id, name
)
INSERT INTO menu_item_options (group_id, name, price, available, position)
SELECT g.id, o.name, o.price, TRUE, o.pos
FROM opt o
JOIN menu_items m ON m.name = o.item
JOIN groups g ON g.menu_item_id = m.id AND g.name = o.grp;

-- ----------------------------------------------------------------------------
-- 5. Sanity checks — abort the whole transaction on any mismatch
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  n_items   int;
  n_groups  int;
  n_options int;
  bad_base  int;
BEGIN
  SELECT count(*) INTO n_items   FROM menu_items;
  SELECT count(*) INTO n_groups  FROM menu_item_option_groups;
  SELECT count(*) INTO n_options FROM menu_item_options;

  IF n_items <> 156 THEN
    RAISE EXCEPTION 'Expected 156 menu items, found % — seed list is off', n_items;
  END IF;
  IF n_groups <> 58 THEN
    RAISE EXCEPTION 'Expected 58 option groups, found % — an item name in the option list did not match a menu item', n_groups;
  END IF;
  IF n_options <> 170 THEN
    RAISE EXCEPTION 'Expected 170 options, found % — an option row failed to attach to its group', n_options;
  END IF;

  -- Every item's base price must equal its cheapest variant (when it has a
  -- priced group), so menu cards can honestly say "from ₹X".
  SELECT count(*) INTO bad_base
  FROM menu_items m
  WHERE EXISTS (
    SELECT 1 FROM menu_item_option_groups g
    JOIN menu_item_options o ON o.group_id = g.id
    WHERE g.menu_item_id = m.id AND o.price IS NOT NULL
  )
  AND m.price <> (
    SELECT min(o.price) FROM menu_item_option_groups g
    JOIN menu_item_options o ON o.group_id = g.id
    WHERE g.menu_item_id = m.id AND o.price IS NOT NULL
  );
  IF bad_base <> 0 THEN
    RAISE EXCEPTION '% item(s) have a base price that is not their cheapest variant', bad_base;
  END IF;
END $$;

COMMIT;
