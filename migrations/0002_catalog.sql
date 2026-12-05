INSERT OR IGNORE INTO skills (id, skill_key, name_ar, description_ar, effect_type, power, energy_cost, cooldown, target, element, status_effect, status_duration, status_power, buff_stat) VALUES
('skill-ember-bite', 'ember-bite', 'نهش اللهب', 'هجوم ناري قوي ضد وحش واحد.', 'damage', 1.45, 2, 1, 'enemy', 'fire', NULL, 0, 0, NULL),
('skill-tidal-shield', 'tidal-shield', 'درع المد', 'يمنح الوحش النشط درعًا يمتص الضرر.', 'shield', 0.24, 1, 1, 'self', 'water', 'shield', 2, 8, NULL),
('skill-thorn-lash', 'thorn-lash', 'سوط الأشواك', 'يفرض السم على الوحش المستهدف.', 'status', 0, 1, 1, 'enemy', 'nature', 'poison', 3, 7, NULL),
('skill-chain-bolt', 'chain-bolt', 'الصاعقة المتسلسلة', 'ضربة برقية سريعة ومدمرة.', 'damage', 1.65, 2, 2, 'enemy', 'lightning', NULL, 0, 0, NULL),
('skill-frost-breath', 'frost-breath', 'نَفَس الصقيع', 'قد يجمّد الوحش المستهدف ويمنعه من الحركة.', 'status', 0, 2, 2, 'enemy', 'ice', 'freeze', 2, 1, NULL),
('skill-shadow-pounce', 'shadow-pounce', 'انقضاض الظل', 'هجوم خفي يزداد ضرره عند الاقتراب من النصر.', 'damage', 1.8, 2, 1, 'enemy', 'dark', NULL, 0, 0, NULL),
('skill-solar-ray', 'solar-ray', 'شعاع الشمس', 'ضوء مقدس يحرق الخصم.', 'damage', 1.55, 2, 1, 'enemy', 'light', NULL, 0, 0, NULL),
('skill-quake', 'quake', 'زلزال الأرض', 'ضربة أرضية تصيب جميع الوحوش المعادية.', 'damage', 0.8, 3, 2, 'enemy_all', 'earth', NULL, 0, 0, NULL),
('skill-arcane-nova', 'arcane-nova', 'موجة السحر', 'انفجار سحري يصيب جميع الأعداء.', 'damage', 0.95, 3, 2, 'enemy_all', 'arcane', NULL, 0, 0, NULL),
('skill-rebirth', 'rebirth', 'البعث', 'يستعيد العنقاء جزءًا من صحتها.', 'heal', 0.35, 2, 2, 'self', 'fire', NULL, 0, 10, NULL),
('skill-abyss-tide', 'abyss-tide', 'موج الهاوية', 'مدّ مائي هائل يصيب جميع الوحوش المعادية.', 'damage', 1.05, 3, 2, 'enemy_all', 'water', NULL, 0, 0, NULL),
('skill-world-roots', 'world-roots', 'جذور العالم', 'أغصان ضخمة تسمم جميع الأعداء.', 'status', 0, 3, 2, 'enemy_all', 'nature', 'poison', 3, 10, NULL),
('skill-flame-burst', 'flame-burst', 'اندلاع اللهب', 'تعويذة نارية تلحق ضررًا بوحش واحد.', 'damage', 1.25, 0, 0, 'enemy', 'fire', NULL, 0, 4, NULL),
('skill-frost-chain', 'frost-chain', 'سلسلة الجليد', 'تعويذة تجمد الوحش المستهدف.', 'status', 0, 0, 0, 'enemy', 'ice', 'freeze', 2, 1, NULL),
('skill-mend', 'mend', 'الشفاء', 'مهارة تستعيد صحة الوحش النشط.', 'heal', 0.3, 0, 0, 'self', 'nature', NULL, 0, 10, NULL),
('skill-stone-guard', 'stone-guard', 'حرس الحجر', 'تجهيز يمنح درعًا قويًا.', 'shield', 0.25, 0, 0, 'self', 'earth', 'shield', 2, 12, NULL),
('skill-arcane-battery', 'arcane-battery', 'بطارية السحر', 'بطاقة خاصة تستعيد طاقتين.', 'energy', 2, 0, 0, 'self', 'arcane', NULL, 0, 0, NULL),
('skill-poison-dart', 'poison-dart', 'سهم السم', 'بطاقة تسمم الوحش المستهدف.', 'status', 0, 0, 0, 'enemy', 'dark', 'poison', 3, 8, NULL),
('skill-war-cry', 'war-cry', 'صيحة الحرب', 'مهارة تزيد هجوم الوحش النشط مؤقتًا.', 'buff', 0, 0, 0, 'self', 'light', NULL, 3, 10, 'atk'),
('skill-meteor', 'meteor', 'النيزك', 'تعويذة مدمرة تصيب جميع الأعداء.', 'damage', 0.75, 0, 0, 'enemy_all', 'fire', NULL, 0, 6, NULL);

INSERT OR IGNORE INTO cards (id, slug, name_ar, name_en, description_ar, card_type, rarity, element, hp, atk, def, energy_cost, image_alt_ar, is_published) VALUES
('card-ember-whelp', 'ember-whelp', 'فَرْخ اللهب', 'Ember Whelp', 'وحش ناري صغير لكنه لا يتراجع أمام أي خصم.', 'monster', 'common', 'fire', 110, 26, 8, 0, 'فرخ لهب برتقالي بعينين متوهجتين', 1),
('card-tide-guardian', 'tide-guardian', 'حارس المد', 'Tide Guardian', 'وحش مائي يستخدم درع المد لحماية فريقه.', 'monster', 'common', 'water', 135, 20, 14, 0, 'حارس بحري يمسك ترسًا زرقاء', 1),
('card-grove-sentinel', 'grove-sentinel', 'حارس الغابة', 'Grove Sentinel', 'كائن طبيعي يسمم خصومه بأغصانه السامة.', 'monster', 'common', 'nature', 125, 22, 11, 0, 'حارس غابة من اللحاء والأوراق', 1),
('card-storm-falcon', 'storm-falcon', 'صقر العاصفة', 'Storm Falcon', 'صقر برق يهاجم بسرعة قبل أن يلمس الأرض.', 'monster', 'rare', 'lightning', 105, 32, 7, 0, 'صقر أزرق تحيط به شرارات برقية', 1),
('card-frost-wyrm', 'frost-wyrm', 'تنين الصقيع', 'Frost Wyrm', 'تنين جليدي يجمد أعداءه في مكانهم.', 'monster', 'rare', 'ice', 130, 28, 10, 0, 'تنين أزرق جليدي بجناحين متجمدين', 1),
('card-shadow-panther', 'shadow-panther', 'نمر الظل', 'Shadow Panther', 'مفترس داكن يظهر من الظلال ليهاجم.', 'monster', 'epic', 'dark', 115, 35, 9, 0, 'نمر أسود بعينين بنفسجيتين', 1),
('card-solar-lion', 'solar-lion', 'أسد الشمس', 'Solar Lion', 'أسد مقدس يحرق الخصوم بنور الشمس.', 'monster', 'epic', 'light', 140, 33, 13, 0, 'أسد ذهبي يحيط به هالة نور', 1),
('card-stone-colossus', 'stone-colossus', 'عملاق الحجر', 'Stone Colossus', 'عملاق أرضي هزّازه يصيب جميع الأعداء.', 'monster', 'epic', 'earth', 165, 27, 18, 0, 'عملاق من الصخر تحيط به شقوق مضيئة', 1),
('card-void-sage', 'void-sage', 'حكيم الفراغ', 'Void Sage', 'ساحر سحر قديم يطلق موجة من الطاقة الأركانية.', 'monster', 'legendary', 'arcane', 125, 38, 11, 0, 'ساحر أرجواني تحيط به كرات سحر', 1),
('card-phoenix', 'phoenix', 'العنقاء', 'Phoenix', 'طائر ناري يولد من رماده ويستعيد صحته.', 'monster', 'legendary', 'fire', 145, 40, 10, 0, 'عنقاء ذهبية بجناحين ملتهبين', 1),
('card-abyss-leviathan', 'abyss-leviathan', 'ليفياثان الهاوية', 'Abyss Leviathan', 'وحش مائي أسطوري يغرق الجميع في موجه.', 'monster', 'mythic', 'water', 190, 42, 16, 0, 'أفعى بحرية هائلة بأسنان لؤلؤية', 1),
('card-world-tree', 'world-tree', 'شجرة العالم', 'World Tree', 'كائن طبيعي خرافي تجذر جذوره في أعدائه.', 'monster', 'mythic', 'nature', 200, 34, 22, 0, 'شجرة عملاقة بعيون مضيئة في جذعها', 1),
('card-flame-burst', 'flame-burst', 'اندلاع ناري', 'Flame Burst', 'تعويذة سريعة تلحق ضررًا ناريًا بوحش معادٍ.', 'spell', 'common', 'fire', 0, 0, 0, 2, 'كرة نارية متوهجة', 1),
('card-frost-chain', 'frost-chain', 'سلسلة الصقيع', 'Frost Chain', 'تعويذة تجمد وحشًا معاديًا لدورين.', 'spell', 'rare', 'ice', 0, 0, 0, 2, 'سلسلة من الجليد الأزرق', 1),
('card-mend', 'mend', 'لمسة الشفاء', 'Mend', 'مهارة طبيعية تعيد الصحة للوحش النشط.', 'skill', 'common', 'nature', 0, 0, 0, 1, 'يد مضيئة تحيط بها أوراق خضراء', 1),
('card-stone-guard', 'stone-guard', 'درع الحجر', 'Stone Guard', 'تجهيز أرضي يمنح درعًا يمتص الضرر.', 'equipment', 'common', 'earth', 0, 0, 0, 1, 'درع صخري محفور برموز قديمة', 1),
('card-arcane-battery', 'arcane-battery', 'بطارية السحر', 'Arcane Battery', 'بطاقة خاصة تستعيد طاقتين فورًا.', 'special', 'rare', 'arcane', 0, 0, 0, 0, 'بلورة أرجوانية تخزن الطاقة', 1),
('card-poison-dart', 'poison-dart', 'سهم السم', 'Poison Dart', 'بطاقة تلوث دم الوحش المستهدف بالسم.', 'special', 'common', 'dark', 0, 0, 0, 1, 'سهم داكن يقطر منه سم أخضر', 1),
('card-war-cry', 'war-cry', 'صيحة الحرب', 'War Cry', 'مهارة مقدسة تزيد هجوم الوحش النشط.', 'skill', 'rare', 'light', 0, 0, 0, 1, 'راية نور تحمل شعار أسد', 1),
('card-meteor', 'meteor', 'سقوط النيزك', 'Meteor', 'تعويذة قوية تصيب جميع الوحوش المعادية.', 'spell', 'epic', 'fire', 0, 0, 0, 3, 'نيزك ملتهب يسقط من السماء', 1);

INSERT OR IGNORE INTO card_skills (card_id, skill_id, slot) VALUES
('card-ember-whelp', 'skill-ember-bite', 0),
('card-tide-guardian', 'skill-tidal-shield', 0),
('card-grove-sentinel', 'skill-thorn-lash', 0),
('card-storm-falcon', 'skill-chain-bolt', 0),
('card-frost-wyrm', 'skill-frost-breath', 0),
('card-shadow-panther', 'skill-shadow-pounce', 0),
('card-solar-lion', 'skill-solar-ray', 0),
('card-stone-colossus', 'skill-quake', 0),
('card-void-sage', 'skill-arcane-nova', 0),
('card-phoenix', 'skill-rebirth', 0),
('card-abyss-leviathan', 'skill-abyss-tide', 0),
('card-world-tree', 'skill-world-roots', 0),
('card-flame-burst', 'skill-flame-burst', 0),
('card-frost-chain', 'skill-frost-chain', 0),
('card-mend', 'skill-mend', 0),
('card-stone-guard', 'skill-stone-guard', 0),
('card-arcane-battery', 'skill-arcane-battery', 0),
('card-poison-dart', 'skill-poison-dart', 0),
('card-war-cry', 'skill-war-cry', 0),
('card-meteor', 'skill-meteor', 0);

INSERT OR IGNORE INTO element_advantages (from_element, to_element, multiplier) VALUES
('fire', 'nature', 1.25), ('fire', 'ice', 1.25),
('water', 'fire', 1.25), ('nature', 'water', 1.25),
('lightning', 'water', 1.25), ('ice', 'nature', 1.25),
('earth', 'lightning', 1.25), ('dark', 'light', 1.25),
('light', 'dark', 1.25), ('arcane', 'dark', 1.2);

INSERT OR IGNORE INTO game_config (config_key, value_json) VALUES
('battle.starting_energy', '2'),
('battle.max_energy', '6'),
('battle.opening_hand_size', '3'),
('battle.max_hand_size', '5'),
('battle.critical_chance', '0.1'),
('rewards.pve_win_coins', '80'),
('rewards.pve_win_gems', '2'),
('rewards.pve_win_xp', '60'),
('rewards.pve_loss_coins', '20'),
('rewards.pve_loss_xp', '20'),
('rewards.daily_base_coins', '100'),
('rewards.daily_base_gems', '2'),
('rewards.daily_base_xp', '30'),
('economy.starter_coins', '300'),
('economy.starter_gems', '10');

INSERT OR IGNORE INTO missions (id, mission_key, name_ar, description_ar, metric, goal, reward_coins, reward_gems, reward_xp, period_key) VALUES
('mission-first-win', 'first-win', 'أول انتصار', 'اربح معركة واحدة ضد الذكاء الاصطناعي.', 'pve_wins', 1, 100, 2, 40, 'permanent'),
('mission-three-wins', 'three-wins', 'سلسلة الانتصارات', 'اربح ثلاث معارك في وضع التحدي.', 'pve_wins', 3, 250, 5, 100, 'permanent'),
('mission-pack-open', 'pack-open', 'اكتشاف جديد', 'افتح حزمة بطاقات واحدة.', 'packs_opened', 1, 75, 0, 25, 'permanent');

INSERT OR IGNORE INTO achievements (id, achievement_key, name_ar, description_ar, metric, goal, reward_coins, reward_gems, reward_xp) VALUES
('achievement-first-battle', 'first-battle', 'خطوة المتحدي', 'أكمل معركتك الأولى.', 'battles_played', 1, 50, 0, 20),
('achievement-collector', 'collector', 'جامع البطاقات', 'امتلك عشر بطاقات مختلفة.', 'unique_cards', 10, 200, 5, 80),
('achievement-level-five', 'level-five', 'متحدٍ صاعد', 'صل إلى المستوى الخامس.', 'level', 5, 300, 10, 0);

INSERT OR IGNORE INTO packs (id, pack_key, name_ar, description_ar, price_coins, price_gems, card_count, rarity_weights_json, is_active) VALUES
('pack-wanderer', 'wanderer', 'حزمة المسافر', 'ثلاث بطاقات بفرصة أكبر للبطاقات الشائعة والنادرة.', 150, 0, 3, '{"common":65,"rare":25,"epic":8,"legendary":2,"mythic":0}', 1),
('pack-hero', 'hero', 'حزمة البطل', 'خمس بطاقات مع فرصة قوية للبطاقات الملحمية.', 0, 25, 5, '{"common":25,"rare":35,"epic":25,"legendary":12,"mythic":3}', 1);

INSERT OR IGNORE INTO shop_offers (id, offer_key, name_ar, description_ar, item_type, item_key, price_currency, price_amount, stock, is_active) VALUES
('offer-coins-small', 'coins-small', 'كيس العملات', 'ألف عملة ذهبية تُضاف فورًا إلى رصيدك.', 'coins', '1000', 'gems', 10, NULL, 1),
('offer-hero-pack', 'hero-pack', 'حزمة البطل', 'حزمة من خمس بطاقات نادرة.', 'pack', 'hero', 'gems', 20, NULL, 1),
('offer-gems-small', 'gems-small', 'بلورات السحر', 'خمس بلورات سحرية.', 'gems', '5', 'coins', 400, NULL, 1);

INSERT OR IGNORE INTO events (id, event_key, name_ar, description_ar, starts_at, ends_at, config_json, is_active) VALUES
('event-journey', 'journey-begin', 'بداية الرحلة', 'معركة افتتاحية لكل متحدٍ جديد. المكافآت مضاعفة لأول انتصار.', '2026-01-01T00:00:00.000Z', '2027-12-31T23:59:59.000Z', '{"first_win_multiplier":2}', 1);

INSERT OR IGNORE INTO announcements (id, title_ar, body_ar, is_published, published_at) VALUES
('announcement-welcome', 'مرحبًا بك في الصدام الأسطوري', 'ابنِ فريقك من ثلاثة وحوش، وافتح حزم البطاقات، وابدأ رحلتك في ساحة التحدي.', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT OR IGNORE INTO updates (id, version, title_ar, notes_ar) VALUES
('update-010', '0.1.0', 'الإصدار التأسيسي', 'المصادقة، المجموعات، بناء الفريق، القتال ضد الذكاء الاصطناعي، الحزم، والمكافآت اليومية.');
