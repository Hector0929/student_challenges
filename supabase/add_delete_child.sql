-- ============================================================
-- 管理孩子：刪除孩子
--
-- 原本網頁直接刪 profiles，但 profiles 沒有允許刪除的規則，所以一筆都刪不掉，
-- 畫面卻顯示「刪除成功」。改成用這個函式刪：
--   - 只有家長本人、而且這台裝置在家長模式（已輸入家長 PIN）才能刪
--   - 只能刪自己家的孩子（不能刪家長自己）
--   - 孩子的星幣、任務紀錄、學習進度、存檔、世界、密碼等會一起刪掉（外鍵 ON DELETE CASCADE）
--   - 其他資料裡只是「由這個孩子建立／審核」的欄位改成空白，資料本身留著
--
-- 執行順序：先跑 add_account_self_service.sql（assert_family_owner），再跑這個檔，再部署新版網站。
-- 可以重複執行。
-- ============================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.delete_family_child(p_child_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_family uuid := assert_family_owner();
    fk record;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = p_child_id AND family_id = v_family AND role = 'child'
    ) THEN
        RAISE EXCEPTION 'child not found in your family' USING ERRCODE = '42501';
    END IF;

    -- 沒有設定連帶刪除的參照（例如「由誰建立」「由誰審核」）先改成空白，不然會擋住刪除
    FOR fk IN
        SELECT c.conrelid::regclass AS tbl, a.attname AS col
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.contype = 'f'
          AND c.confrelid = 'public.profiles'::regclass
          AND c.confdeltype IN ('a', 'r')
          AND NOT a.attnotnull
    LOOP
        EXECUTE format('UPDATE %s SET %I = NULL WHERE %I = $1', fk.tbl, fk.col, fk.col) USING p_child_id;
    END LOOP;

    DELETE FROM profiles WHERE id = p_child_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_family_child(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_family_child(uuid) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
