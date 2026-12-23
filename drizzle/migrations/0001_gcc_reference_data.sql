INSERT INTO settings (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (1, 'Moss Green', 'GCC-BN-001-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (2, 'Teal', 'GCC-BN-002-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (5, 'Slate Blue', 'GCC-BN-005-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (10, 'Ochre', 'GCC-BN-010-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (20, 'Terracotta', 'GCC-BN-020-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (50, 'Deep Plum', 'GCC-BN-050-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (100, 'Graphite', 'GCC-BN-100-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (200, 'Brushed Gold', 'GCC-BN-200-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
--> statement-breakpoint
INSERT INTO banknotes (denomination, color, serial, front_key, back_key) VALUES (500, 'Emerald', 'GCC-BN-500-0001', 'obverse', 'reverse') ON CONFLICT (denomination) DO NOTHING;
