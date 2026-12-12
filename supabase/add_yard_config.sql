-- ============================================================
-- 院子：每位家庭成員的院子（小木屋、樹、石頭、花叢、池塘的位置和樣子）
-- 前端資料定義：src/features/yard/yardModel.ts（YardConfig v2）
--
-- yard_inventory 是「倉庫」：每一種東西總共買了幾個（{"pine": 3, "pond": 1}），
-- 用 add_yard_items.sql 的 buy_yard_items 買。存院子時，放出來的數量不能超過倉庫的數量
-- （第一棟小木屋免費），防止繞過畫面直接存。
--
-- 權限照 set_room_config：小孩用家長的登入在操作，所以讓「同一個家庭的人」都能存，
-- 不放寬 profiles 整張表的 UPDATE 權限。
-- 孩子設了密碼的話，和房間一樣要解鎖才能改（secure_child_writes.sql 的 guard_child_row）。
--
-- 執行順序：在 add_room_config.sql、secure_child_writes.sql 之後執行。可以重複執行。
-- ============================================================
BEGIN;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS yard_config JSONB;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS yard_inventory JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.set_yard_config(p_profile_id uuid, p_config jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_inventory JSONB;
    v_over TEXT;
BEGIN
    IF p_config IS NOT NULL AND (
        jsonb_typeof(p_config) <> 'object'
        OR pg_column_size(p_config) > 16384
        -- items 一定要是陣列，最多 80 個（CASE：不是陣列時不能算長度）
        OR CASE WHEN jsonb_typeof(p_config->'items') = 'array' THEN jsonb_array_length(p_config->'items') > 80 ELSE p_config ? 'items' END
    ) THEN
        RAISE EXCEPTION 'invalid yard config' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM profiles actor
        JOIN profiles target ON target.id = p_profile_id
        WHERE actor.id = auth.uid()
          AND (
            actor.id = target.id
            OR (actor.family_id IS NOT NULL AND actor.family_id = target.family_id)
          )
    ) THEN
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;

    -- 放出來的數量不能超過倉庫（第一棟小木屋免費、階梯跟著高地）
    SELECT COALESCE(yard_inventory, '{}'::jsonb) INTO v_inventory FROM profiles WHERE id = p_profile_id;
    SELECT placed.kind INTO v_over
    FROM (
        SELECT item->>'kind' AS kind, count(*) AS n
        FROM jsonb_array_elements(COALESCE(p_config->'items', '[]'::jsonb)) AS item
        GROUP BY item->>'kind'
    ) placed
    WHERE placed.n > CASE
        WHEN placed.kind = 'cabin' THEN 1 + COALESCE((v_inventory->>'cabin')::int, 0)
        -- 階梯跟著高地：買幾塊高地就能放幾組階梯
        WHEN placed.kind = 'stairs' THEN COALESCE((v_inventory->>'hill')::int, 0)
        ELSE COALESCE((v_inventory->>placed.kind)::int, 0)
    END
    LIMIT 1;
    IF v_over IS NOT NULL THEN
        RAISE EXCEPTION 'not in inventory: %', v_over USING ERRCODE = '22023';
    END IF;

    UPDATE profiles SET yard_config = p_config WHERE id = p_profile_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_yard_config(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_yard_config(uuid, jsonb) TO authenticated;

-- 有密碼的孩子：要解鎖或家長模式才能改院子、買院子的東西
DROP TRIGGER IF EXISTS guard_child_profile_yard ON public.profiles;
CREATE TRIGGER guard_child_profile_yard
    BEFORE UPDATE OF yard_config, yard_inventory ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_child_row('id');

COMMIT;

NOTIFY pgrst, 'reload schema';
