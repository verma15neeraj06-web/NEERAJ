import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { BatchItem, BatchResponse } from "drizzle-orm/batch";
import { db as pgDb, schema } from "../../src/db/index.ts";

export type AppDB = Omit<NeonHttpDatabase<typeof schema>, "transaction" | "batch">;

export const db: AppDB = pgDb as unknown as AppDB;

export async function atomic<T extends Readonly<[BatchItem<"pg">, ...BatchItem<"pg">[]]>>(
  build: (d: AppDB) => T,
): Promise<BatchResponse<T>> {
  const out: unknown[] = [];
  await pgDb.transaction(async (tx) => {
    for (const q of build(tx as unknown as AppDB)) out.push(await q);
  });
  return out as BatchResponse<T>;
}

export { schema };
export type DB = AppDB;
export { isUniqueViolation } from "./db-errors";
