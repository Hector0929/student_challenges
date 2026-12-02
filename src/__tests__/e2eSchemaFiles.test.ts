import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// 端對端測試的本機資料庫要用到 supabase/ 裡每一個 SQL 檔（順序寫在 tests/e2e-db/localSupabase.ts）
describe('端對端測試資料庫', () => {
    it('supabase/ 的每個 SQL 檔都有列在 SCHEMA_FILES 裡', () => {
        const root = resolve(__dirname, '../..');
        const src = readFileSync(resolve(root, 'tests/e2e-db/localSupabase.ts'), 'utf8');
        const block = src.match(/export const SCHEMA_FILES = \[([\s\S]*?)\];/)![1];
        const listed = [...block.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
        const files = readdirSync(resolve(root, 'supabase'))
            .filter((f) => f.endsWith('.sql'))
            .map((f) => f.replace(/\.sql$/, ''));
        expect([...listed].sort()).toEqual([...files].sort());
        expect(new Set(listed).size).toBe(listed.length);
    });
});
