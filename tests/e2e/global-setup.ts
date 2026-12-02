import { rebuildSchema } from '../e2e-db/localSupabase';

/** 每次跑端對端測試前：清空本機測試資料庫，用專案裡的 SQL 重建 */
export default function globalSetup() {
    rebuildSchema();
}
