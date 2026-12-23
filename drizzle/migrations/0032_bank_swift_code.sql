UPDATE "bank_accounts" SET "swift_code" = 'GCCBINGW001' WHERE "kind" = 'current' AND ("swift_code" IS NULL OR "swift_code" <> 'GCCBINGW001');
