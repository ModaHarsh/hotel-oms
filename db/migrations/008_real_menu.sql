-- ============================================================================
-- Hotel OMS — 008_real_menu.sql
-- ----------------------------------------------------------------------------
-- Replaces the placeholder seed menu with the REAL Accordd Premier menu
-- (vegetarian + non-vegetarian cards).
--
-- ⚠️  DESTRUCTIVE, BY DESIGN: this wipes ALL existing order history (test data
-- from development) and hard-deletes the 12 placeholder menu items. It must be
-- run BEFORE real service begins. Re-running it later will fail on the
-- menu_items delete if real orders exist (order_items → menu_items is
-- RESTRICT) — that failure is a safety feature, not a bug.
--
-- Conventions:
--   * Prices are INTEGER paise (₹1 = 100 paise), e.g. ₹199 → 19900.
--   * Menu variants with DIFFERENT prices ("Dosa 149/169/199") become separate
--     rows — the waiter must fire an exactly-priced item.
--   * Same-price preparation choices ("Dal — tadka / fry / palak") stay ONE row
--     with the choices in the description; the waiter picks via the item note.
--   * Station routing is a best-guess mapping (which kitchen lane cooks it).
--     Anything wrong is remappable live from the admin panel — no re-run needed.
--
-- Run order: after 001..007.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 1. Wipe development/test order history and the placeholder menu
-- ----------------------------------------------------------------------------
-- Deleting sessions cascades to orders → order_items, which then frees the
-- menu_items rows for deletion (they are RESTRICT-protected while referenced).
DELETE FROM table_sessions;
DELETE FROM kot_counters;
UPDATE tables SET status = 'free';
DELETE FROM menu_items;

-- ----------------------------------------------------------------------------
-- 2. Load the real menu
-- ----------------------------------------------------------------------------
INSERT INTO menu_items (name, description, price, category, station_id, available)
SELECT v.name, v.description, v.price, v.category, s.id, TRUE
FROM (VALUES
  -- ==== BREAKFAST (À la carte breakfast) ====================================
  ('Fresh Seasonal Juice',              NULL::text,                                                                          19900, 'Breakfast', 'Continental'),
  ('Canned Juice',                      NULL,                                                                                12000, 'Breakfast', 'Continental'),
  ('Choice of Cereals',                 'oats / corn / chocos — with hot or cold milk',                                      14900, 'Breakfast', 'Continental'),
  ('Fresh Fruit Platter',               NULL,                                                                                21000, 'Breakfast', 'Continental'),
  ('Stuffed Tawa Paratha',              'two pieces — aloo / gobhi / muli / paneer, served with curd & pickle',              22500, 'Breakfast', 'Indian'),
  ('Tawa Paratha Plain',                'two pieces, served with curd & pickle',                                             19900, 'Breakfast', 'Indian'),
  ('Poori Bhaji',                       'four pieces of poori, served with curd & pickle',                                   19900, 'Breakfast', 'Indian'),
  ('Plain Dosa',                        'with sambhar & coconut chutney',                                                    14900, 'Breakfast', 'South Indian'),
  ('Onion Dosa',                        'with sambhar & coconut chutney',                                                    16900, 'Breakfast', 'South Indian'),
  ('Paneer Dosa',                       'with sambhar & coconut chutney',                                                    19900, 'Breakfast', 'South Indian'),
  ('Uttapam',                           'served with sambhar & coconut chutney',                                             12000, 'Breakfast', 'South Indian'),
  ('Idli',                              'served with sambhar & coconut chutney',                                             12000, 'Breakfast', 'South Indian'),
  ('Medu Wada',                         'served with sambhar & coconut chutney',                                             12000, 'Breakfast', 'South Indian'),
  ('Upma',                              'served with sambhar & coconut chutney',                                             12000, 'Breakfast', 'South Indian'),
  ('Chole Combo',                       'bhatura / kulcha / rice, served with lachha onion & pickle',                        22500, 'Breakfast', 'Indian'),

  -- ==== SANDWICHES (Breads & spreads, veg + non-veg) ========================
  ('Club Sandwich (Veg)',               NULL,                                                                                26000, 'Sandwiches', 'Continental'),
  ('Plain Sandwich',                    NULL,                                                                                14000, 'Sandwiches', 'Continental'),
  ('Grilled Sandwich',                  NULL,                                                                                18000, 'Sandwiches', 'Continental'),
  ('Chilli Cheese Toast',               NULL,                                                                                22500, 'Sandwiches', 'Continental'),
  ('Club Sandwich (Non-Veg)',           NULL,                                                                                24900, 'Sandwiches', 'Continental'),
  ('Chicken Sandwich (Plain)',          NULL,                                                                                19900, 'Sandwiches', 'Continental'),
  ('Chicken Sandwich (Grilled)',        NULL,                                                                                24900, 'Sandwiches', 'Continental'),
  ('Chicken Sandwich (Jungle)',         NULL,                                                                                27900, 'Sandwiches', 'Continental'),

  -- ==== SNACKS (Bites & nibbles, veg + non-veg) =============================
  ('French Fries',                      NULL,                                                                                24900, 'Snacks', 'Continental'),
  ('Assorted Veg Pakoda',               NULL,                                                                                25000, 'Snacks', 'Indian'),
  ('Jalapeno Roll',                     NULL,                                                                                38000, 'Snacks', 'Continental'),
  ('Select Your Own Pasta (Veg)',       'farfalle / spaghetti / penne / macaroni / fusilli — sauce: napoletana / cheese / pesto / arrabiatta', 36000, 'Snacks', 'Continental'),
  ('Chicken Pakoda',                    NULL,                                                                                35900, 'Snacks', 'Indian'),
  ('Chicken Cutlet',                    NULL,                                                                                35900, 'Snacks', 'Continental'),
  ('Eggs to Order',                     NULL,                                                                                15000, 'Snacks', 'Continental'),
  ('Select Your Own Pasta (Chicken)',   'sauce: napoletana / cheese / pesto / arrabiatta',                                   42500, 'Snacks', 'Continental'),

  -- ==== SOUPS (veg + non-veg) ===============================================
  ('Choice of Cream Soup',              'tomato / veg / mushroom / spinach',                                                 18000, 'Soups', 'Continental'),
  ('Choice of Veg Soup',                'manchow / hot & sour / lemon coriander / clear / chilli lemon',                     18000, 'Soups', 'Chinese'),
  ('Sweet Corn Veg Soup',               NULL,                                                                                18000, 'Soups', 'Chinese'),
  ('Kashmiri Yakhni Shorba',            NULL,                                                                                20500, 'Soups', 'Indian'),
  ('Chicken Sweet Corn Soup',           NULL,                                                                                20500, 'Soups', 'Chinese'),
  ('Chicken Soup',                      NULL,                                                                                20500, 'Soups', 'Chinese'),

  -- ==== SALADS & RAITA (Garden fresh) =======================================
  ('Plain Curd',                        'fresh yogurt',                                                                      17500, 'Salads & Raita', 'Indian'),
  ('Raita',                             'pudina / vegetable / boondi / pineapple',                                           18500, 'Salads & Raita', 'Indian'),
  ('Fresh Green Salad',                 NULL,                                                                                14900, 'Salads & Raita', 'Indian'),
  ('Kachumber Salad',                   NULL,                                                                                12000, 'Salads & Raita', 'Indian'),
  ('Chicken Tikka Salad',               NULL,                                                                                35900, 'Salads & Raita', 'Tandoor'),

  -- ==== TANDOORI VEG (From the tandoor) =====================================
  ('Paneer Tikka',                      'classic / achari / hariyali',                                                       38000, 'Tandoori Veg', 'Tandoor'),
  ('Paneer Laziz Tikka',                NULL,                                                                                38000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Momos (Veg)',              NULL,                                                                                26500, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Momos (Paneer)',           NULL,                                                                                31500, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Momos (Corn)',             NULL,                                                                                36500, 'Tandoori Veg', 'Tandoor'),
  ('Cottage Cheese Kebab',              NULL,                                                                                37500, 'Tandoori Veg', 'Tandoor'),
  ('Corn Kebab',                        NULL,                                                                                37500, 'Tandoori Veg', 'Tandoor'),
  ('Sunhari Khasta Kebab',              NULL,                                                                                35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Veg Platter',              NULL,                                                                                82000, 'Tandoori Veg', 'Tandoor'),
  ('Hara Bhara Kebab',                  NULL,                                                                                35000, 'Tandoori Veg', 'Tandoor'),
  ('Dahi Ka Kebab',                     NULL,                                                                                35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Gobhi',                    NULL,                                                                                35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Aloo',                     NULL,                                                                                35000, 'Tandoori Veg', 'Tandoor'),
  ('Tandoori Mushroom',                 NULL,                                                                                40000, 'Tandoori Veg', 'Tandoor'),

  -- ==== CHINESE VEG (Chinese + oriental main course) ========================
  ('Corn Lovely / Sauté',               NULL,                                                                                35000, 'Chinese Veg', 'Chinese'),
  ('Paneer Lovely / Sauté',             NULL,                                                                                38000, 'Chinese Veg', 'Chinese'),
  ('Veg Manchurian',                    NULL,                                                                                31000, 'Chinese Veg', 'Chinese'),
  ('Gobhi Manchurian',                  NULL,                                                                                34900, 'Chinese Veg', 'Chinese'),
  ('Paneer Manchurian',                 NULL,                                                                                38000, 'Chinese Veg', 'Chinese'),
  ('Chilli Veg',                        NULL,                                                                                32000, 'Chinese Veg', 'Chinese'),
  ('Chilli Paneer',                     NULL,                                                                                38000, 'Chinese Veg', 'Chinese'),
  ('Chilli Mushroom',                   NULL,                                                                                39900, 'Chinese Veg', 'Chinese'),
  ('Chinese Bhel',                      NULL,                                                                                31000, 'Chinese Veg', 'Chinese'),
  ('Corn Salt & Pepper',                NULL,                                                                                35000, 'Chinese Veg', 'Chinese'),
  ('Paneer Salt & Pepper',              NULL,                                                                                38000, 'Chinese Veg', 'Chinese'),
  ('Veg Spring Roll',                   NULL,                                                                                32900, 'Chinese Veg', 'Chinese'),
  ('Dragon Potato',                     'veg / paneer / corn',                                                               34900, 'Chinese Veg', 'Chinese'),
  ('Crispy Veg',                        NULL,                                                                                32500, 'Chinese Veg', 'Chinese'),
  ('Veg Salt & Pepper',                 NULL,                                                                                32500, 'Chinese Veg', 'Chinese'),
  ('Veg Singapore Noodles',             NULL,                                                                                32000, 'Chinese Veg', 'Chinese'),
  ('American Chopsuey',                 NULL,                                                                                37900, 'Chinese Veg', 'Chinese'),
  ('Vegetable of Your Choice (Gravy)',  'manchurian / schezwan / almond / chow chow / sweet & sour',                         38000, 'Chinese Veg', 'Chinese'),
  ('Veg Hakka Noodles',                 NULL,                                                                                29900, 'Chinese Veg', 'Chinese'),
  ('Veg Triple Schezwan Fried Rice',    'three-layered rice & noodles with manchurian balls',                                36900, 'Chinese Veg', 'Chinese'),
  ('Veg Fried Rice',                    NULL,                                                                                32000, 'Chinese Veg', 'Chinese'),
  ('Veg Schezwan Fried Rice',           NULL,                                                                                35900, 'Chinese Veg', 'Chinese'),

  -- ==== CONTINENTAL & SIZZLERS (veg + non-veg western kitchen) ==============
  ('Veg Au Gratin',                     'assorted vegetables in white sauce, gratinated',                                    39900, 'Continental & Sizzlers', 'Continental'),
  ('Cottage Cheese Steak',              'marinated in mustard sauce with rice & vegetables',                                 42500, 'Continental & Sizzlers', 'Continental'),
  ('Veg Lasagna',                       'mixed vegetables, tomato concasse & cream spinach',                                 42500, 'Continental & Sizzlers', 'Continental'),
  ('Cottage Cheese Sizzler',            'paneer pattie with butter rice & sautéed vegetables',                               42500, 'Continental & Sizzlers', 'Continental'),
  ('Veg Pattie Sizzler',                'grilled pattie, babycorn fritters, mushroom & spinach-stuffed rice in green pepper', 42500, 'Continental & Sizzlers', 'Continental'),
  ('Chicken Schezwan Sizzler',          NULL,                                                                                44900, 'Continental & Sizzlers', 'Continental'),
  ('Fried Chicken',                     NULL,                                                                                44900, 'Continental & Sizzlers', 'Continental'),
  ('Roast Chicken',                     NULL,                                                                                44900, 'Continental & Sizzlers', 'Continental'),
  ('Grilled Chicken',                   NULL,                                                                                44900, 'Continental & Sizzlers', 'Continental'),
  ('Grilled Fish',                      NULL,                                                                                42000, 'Continental & Sizzlers', 'Continental'),
  ('Fish Finger',                       NULL,                                                                                42000, 'Continental & Sizzlers', 'Continental'),

  -- ==== PANEER MAINS (Swad paneer ka) =======================================
  ('Paneer Aap Ki Pasand',              'lababdar / makhni / tikka masala / kadhai / mutter / kolhapuri / achari',           41000, 'Paneer Mains', 'Indian'),
  ('Paneer Patiala',                    NULL,                                                                                41000, 'Paneer Mains', 'Indian'),
  ('Kaju Curry',                        NULL,                                                                                42500, 'Paneer Mains', 'Indian'),
  ('Paneer Shahi Sona',                 NULL,                                                                                41000, 'Paneer Mains', 'Indian'),
  ('Methi Mutter Malai',                NULL,                                                                                39900, 'Paneer Mains', 'Indian'),
  ('Malai Kofta Curry',                 NULL,                                                                                39900, 'Paneer Mains', 'Indian'),

  -- ==== VEG MAINS (Subji ki bahar) ==========================================
  ('Veg Mazedar',                       NULL,                                                                                35900, 'Veg Mains', 'Indian'),
  ('Subz Hyderabadi / Kadhai / Jalfrezi', NULL,                                                                              35900, 'Veg Mains', 'Indian'),
  ('Vegetable Kofta Curry',             NULL,                                                                                35900, 'Veg Mains', 'Indian'),
  ('Corn Methi Masala',                 NULL,                                                                                35900, 'Veg Mains', 'Indian'),
  ('Seasonal Vegetables',               NULL,                                                                                35900, 'Veg Mains', 'Indian'),
  ('Bhindi',                            'do pyaza / jaipuri',                                                                35900, 'Veg Mains', 'Indian'),
  ('Aloo',                              'gobhi / mutter / jeera / methi leaves',                                             32500, 'Veg Mains', 'Indian'),
  ('Palak',                             'lasooni / corn',                                                                    35900, 'Veg Mains', 'Indian'),
  ('Mirch Tamatar Ka Salan',            NULL,                                                                                39900, 'Veg Mains', 'Indian'),
  ('Pindi Chana',                       NULL,                                                                                35900, 'Veg Mains', 'Indian'),
  ('Dum Aloo Kashmiri',                 NULL,                                                                                39500, 'Veg Mains', 'Indian'),
  ('Mushroom',                          'kadhai / do pyaza / masala',                                                        41000, 'Veg Mains', 'Indian'),

  -- ==== DAL & RICE (Dal aur chawal) =========================================
  ('Dal',                               'tadka / fry / palak',                                                               33000, 'Dal & Rice', 'Indian'),
  ('Dal Makhni',                        NULL,                                                                                35000, 'Dal & Rice', 'Indian'),
  ('Steamed Rice',                      NULL,                                                                                25900, 'Dal & Rice', 'Indian'),
  ('Rice',                              'curd / jeera',                                                                      31000, 'Dal & Rice', 'Indian'),
  ('Khichdi',                           'veg / dal',                                                                         32000, 'Dal & Rice', 'Indian'),
  ('Pulao',                             'veg / peas / mint / onion / moti / kashmiri',                                       32000, 'Dal & Rice', 'Indian'),
  ('Veg Biryani',                       NULL,                                                                                37500, 'Dal & Rice', 'Indian'),

  -- ==== BREADS (Daawat-e-roti) — tandoor breads bake in the tandoor,
  -- tawa breads + papad come from the Indian kitchen =========================
  ('Plain Naan',                        NULL,                                                                                 6500, 'Breads', 'Tandoor'),
  ('Butter Naan',                       NULL,                                                                                 7500, 'Breads', 'Tandoor'),
  ('Garlic Naan',                       NULL,                                                                                 8500, 'Breads', 'Tandoor'),
  ('Cheese Naan',                       NULL,                                                                                10500, 'Breads', 'Tandoor'),
  ('Tandoori Roti (Plain)',             NULL,                                                                                 4500, 'Breads', 'Tandoor'),
  ('Tandoori Roti (Butter)',            NULL,                                                                                 5000, 'Breads', 'Tandoor'),
  ('Paratha',                           'laccha / pudina',                                                                    7500, 'Breads', 'Tandoor'),
  ('Masala Kulcha',                     NULL,                                                                                 9900, 'Breads', 'Tandoor'),
  ('Tawa Roti (Plain)',                 NULL,                                                                                 4500, 'Breads', 'Indian'),
  ('Tawa Roti (Butter)',                NULL,                                                                                 5000, 'Breads', 'Indian'),
  ('Missi Roti',                        NULL,                                                                                 6000, 'Breads', 'Tandoor'),
  ('Bread Basket',                      'five types of Indian bread',                                                        34900, 'Breads', 'Tandoor'),
  ('Papad',                             'roast / fry',                                                                        7500, 'Breads', 'Indian'),
  ('Masala Papad',                      'roast / fry',                                                                       10000, 'Breads', 'Indian'),

  -- ==== DESSERTS (Mithaas) ==================================================
  ('Gulab Jamun',                       NULL,                                                                                12500, 'Desserts', 'Indian'),
  ('Moong Dal Halwa',                   NULL,                                                                                19900, 'Desserts', 'Indian'),
  ('Ice-Cream',                         'regular / premium',                                                                 18000, 'Desserts', 'Continental'),
  ('Natural Ice-Cream',                 NULL,                                                                                24900, 'Desserts', 'Continental'),
  ('Tutti Frutti Ice-Cream (Small)',    NULL,                                                                                21000, 'Desserts', 'Continental'),
  ('Tutti Frutti Ice-Cream (Large)',    NULL,                                                                                27500, 'Desserts', 'Continental'),
  ('Sizzling Brownie',                  NULL,                                                                                32000, 'Desserts', 'Continental'),
  ('Sizzling Brownie with Ice-Cream',   NULL,                                                                                36900, 'Desserts', 'Continental'),

  -- ==== BEVERAGES — Indian drinks from the Indian kitchen; the rest from the
  -- Continental/pantry side ==================================================
  ('Tea',                               NULL,                                                                                 7000, 'Beverages', 'Continental'),
  ('Coffee',                            NULL,                                                                                 9500, 'Beverages', 'Continental'),
  ('Green Tea',                         NULL,                                                                                 9500, 'Beverages', 'Continental'),
  ('Packaged Drinking Water',           NULL,                                                                                 4000, 'Beverages', 'Continental'),
  ('Buttermilk',                        'salted / sweet',                                                                     9000, 'Beverages', 'Indian'),
  ('Aerated Water',                     'soft drinks',                                                                        4900, 'Beverages', 'Continental'),
  ('Cold Coffee',                       'with ice-cream',                                                                    19900, 'Beverages', 'Continental'),
  ('Fresh Lime Water',                  'salted / sweet / both',                                                              6000, 'Beverages', 'Continental'),
  ('Fresh Lime Soda',                   'salted / sweet / both',                                                              9000, 'Beverages', 'Continental'),
  ('Choice of Shakes',                  'vanilla / strawberry / chocolate / mango',                                          19900, 'Beverages', 'Continental'),
  ('Lassi',                             'salted / sweet',                                                                    14900, 'Beverages', 'Indian'),

  -- ==== TANDOORI NON-VEG (Tandoori starters) ================================
  ('Jhinga Tandoor Se',                 NULL,                                                                                62900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Tikka',                        'hariyali / peshawari',                                                              42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Kali Mirch Tikka',             NULL,                                                                                42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Afghani Tikka',                NULL,                                                                                44900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Afghani Tangdi',               'three pieces',                                                                      52500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Murg Malai Tikka',                  NULL,                                                                                42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Mahi Tikka',                        'malai / hariyali / ajwaini / pepper',                                               42500, 'Tandoori Non-Veg', 'Tandoor'),
  ('Tandoori Chicken (Half)',           NULL,                                                                                42000, 'Tandoori Non-Veg', 'Tandoor'),
  ('Tandoori Chicken (Full)',           NULL,                                                                                72000, 'Tandoori Non-Veg', 'Tandoor'),
  ('Tandoori Momos (Chicken)',          NULL,                                                                                39900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Mansahari Tandoori Platter',        NULL,                                                                               104900, 'Tandoori Non-Veg', 'Tandoor'),
  ('Chicken Seekh Kebab',               NULL,                                                                                42500, 'Tandoori Non-Veg', 'Tandoor'),

  -- ==== CHINESE NON-VEG (Oriental appetizers) ===============================
  ('Choice of Jhinga',                  NULL,                                                                                62900, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Pepper Salt',               NULL,                                                                                41000, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Chilli / Garlic / Schezwan / 65', NULL,                                                                          41000, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Lollipop',                  NULL,                                                                                44900, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Spring Roll',               NULL,                                                                                41000, 'Chinese Non-Veg', 'Chinese'),
  ('Chicken Manchurian',                NULL,                                                                                41000, 'Chinese Non-Veg', 'Chinese'),

  -- ==== NON-VEG MAINS (Signature curries) ===================================
  ('Mutton Rogan Josh',                 NULL,                                                                                54900, 'Non-Veg Mains', 'Indian'),
  ('Bhuna Mutton',                      NULL,                                                                                54900, 'Non-Veg Mains', 'Indian'),
  ('Laal Maas',                         NULL,                                                                                54900, 'Non-Veg Mains', 'Indian'),
  ('Murg Curry Wala',                   NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Kadhai Murg',                       NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Murg Tikka Masala',                 NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Dhaba Murg',                        NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Chicken Butter Masala',             NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Chicken Kassa / Bhuna / Latpat',    NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Chicken Kolhapuri / Hyderabadi',    NULL,                                                                                47500, 'Non-Veg Mains', 'Indian'),
  ('Macher Jhol',                       NULL,                                                                                45900, 'Non-Veg Mains', 'Indian'),
  ('Sarso Bata Macher Jhol',            NULL,                                                                                45900, 'Non-Veg Mains', 'Indian'),

  -- ==== NON-VEG RICE & NOODLES ==============================================
  ('Chicken Biryani',                   NULL,                                                                                45000, 'Non-Veg Rice & Noodles', 'Indian'),
  ('Mutton Biryani',                    NULL,                                                                                54900, 'Non-Veg Rice & Noodles', 'Indian'),
  ('Egg Hakka Noodles',                 NULL,                                                                                32500, 'Non-Veg Rice & Noodles', 'Chinese'),
  ('Chicken Hakka Noodles',             NULL,                                                                                34900, 'Non-Veg Rice & Noodles', 'Chinese'),
  ('Chicken Fried Rice',                NULL,                                                                                35000, 'Non-Veg Rice & Noodles', 'Chinese'),
  ('Mutton Fried Rice',                 NULL,                                                                                39900, 'Non-Veg Rice & Noodles', 'Chinese'),
  ('Mix Fried Rice',                    NULL,                                                                                49900, 'Non-Veg Rice & Noodles', 'Chinese')
) AS v(name, description, price, category, station)
JOIN stations s ON s.name = v.station;
