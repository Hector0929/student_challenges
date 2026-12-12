-- ============================================================
-- 院子小舖：用星幣買院子裡的東西（小木屋、樹、石頭、花叢、池塘、高地、瀑布、石燈籠、步道、圍籬、灌木叢、木桶、木箱、長椅、小攤子），放進倉庫（profiles.yard_inventory）
-- 前端商品清單：src/features/yard/yardModel.ts 的 YARD_ITEMS（價格必須和下面的表一致，測試會比對）
--
-- 第一棟小木屋免費，不用買（set_yard_config 會多算一棟）；階梯不單獨賣，每買一塊高地送一組。
-- 花的星幣和裝扮小舖算在一起（game_id 一樣用 cosmetics: 開頭）：
-- 家長關掉裝扮小舖、或設了每週上限，院子小舖也一起照規則。
--
-- 執行順序：在 add_cosmetics_shop.sql、add_yard_config.sql 之後執行。可以重複執行。
-- ============================================================
BEGIN;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS yard_inventory JSONB NOT NULL DEFAULT '{}'::jsonb;

-- p_items：{"pine": 3, "rock": 1}，一次最多 20 個
CREATE OR REPLACE FUNCTION public.buy_yard_items(p_profile_id uuid, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_inventory JSONB;
    v_unknown TEXT;
    v_bad BOOLEAN;
    v_count INTEGER;
    v_total INTEGER;
    v_names TEXT;
    v_code TEXT;
    v_balance INTEGER;
    v_open BOOLEAN;
    v_limit INTEGER;
    v_week_spent INTEGER;
BEGIN
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'object' THEN
        RAISE EXCEPTION 'invalid items';
    END IF;
    -- 每一種的數量要是 1 以上的整數（CASE：不是整數時不能轉型）
    SELECT
        bool_or(CASE WHEN jsonb_typeof(value) = 'number' AND value::text ~ '^[0-9]{1,3}$' THEN value::text::int < 1 ELSE true END),
        COALESCE(sum(CASE WHEN jsonb_typeof(value) = 'number' AND value::text ~ '^[0-9]{1,3}$' THEN value::text::int ELSE 0 END), 0)
    INTO v_bad, v_count
    FROM jsonb_each(p_items);
    IF v_bad IS NOT FALSE OR v_count < 1 OR v_count > 20 THEN
        RAISE EXCEPTION 'invalid items';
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
        RAISE EXCEPTION 'not allowed';
    END IF;

    -- 鎖住這一列，連點兩下也不會扣兩次錢
    SELECT COALESCE(yard_inventory, '{}'::jsonb) INTO v_inventory FROM profiles WHERE id = p_profile_id FOR UPDATE;

    WITH catalog(kind, name, price, sort) AS (
        VALUES
            ('cabin', '小木屋', 300, 1),
            ('pine', '松樹', 20, 2),
            ('oak', '圓圓樹', 20, 3),
            ('sakura', '櫻花樹', 40, 4),
            ('rock', '石頭', 15, 5),
            ('flower', '花叢', 10, 6),
            ('pond', '池塘', 60, 7),
            ('hill', '高地', 80, 8),
            ('waterfall', '瀑布', 120, 9),
            ('lantern', '石燈籠', 25, 10),
            ('path', '石板步道', 10, 11),
            ('fence', '木圍籬', 15, 12),
            ('bush', '灌木叢', 15, 13),
            ('barrel', '木桶', 20, 14),
            ('crate', '木箱', 10, 15),
            ('bench', '長椅', 30, 16),
            ('stall', '小攤子', 60, 17)
    ),
    wanted AS (
        SELECT key AS kind, value::text::int AS n FROM jsonb_each(p_items)
    )
    SELECT
        (SELECT w.kind FROM wanted w LEFT JOIN catalog c ON c.kind = w.kind WHERE c.kind IS NULL LIMIT 1),
        SUM(c.price * w.n),
        string_agg(c.name || '×' || w.n, '、' ORDER BY c.sort),
        string_agg(c.kind || '*' || w.n, ',' ORDER BY c.sort)
    INTO v_unknown, v_total, v_names, v_code
    FROM wanted w
    JOIN catalog c ON c.kind = w.kind;

    IF v_unknown IS NOT NULL THEN
        RAISE EXCEPTION 'unknown item: %', v_unknown;
    END IF;

    -- 家長的規則（和裝扮小舖共用；沒有設定過＝開放、不限制）
    SELECT COALESCE(fs.cosmetics_shop_enabled, true), fs.cosmetics_weekly_limit
    INTO v_open, v_limit
    FROM profiles p
    LEFT JOIN family_settings fs ON fs.family_id = p.family_id
    WHERE p.id = p_profile_id;

    IF NOT v_open THEN
        RAISE EXCEPTION 'shop closed';
    END IF;

    IF v_limit IS NOT NULL THEN
        SELECT COALESCE(-SUM(amount), 0) INTO v_week_spent
        FROM star_transactions
        WHERE user_id = p_profile_id
          AND type = 'spend'
          AND game_id LIKE 'cosmetics:%'
          AND created_at >= (date_trunc('week', now() AT TIME ZONE 'Asia/Taipei') AT TIME ZONE 'Asia/Taipei');
        IF v_week_spent + v_total > v_limit THEN
            RAISE EXCEPTION 'weekly limit: spent %, need %, limit %', v_week_spent, v_total, v_limit;
        END IF;
    END IF;

    v_balance := get_child_star_balance(p_profile_id);
    IF v_balance < v_total THEN
        RAISE EXCEPTION 'not enough stars: need %, have %', v_total, v_balance;
    END IF;

    INSERT INTO star_transactions (user_id, amount, type, description, game_id, created_by)
    VALUES (p_profile_id, -v_total, 'spend', '院子小舖: ' || v_names, 'cosmetics:yard-items:' || v_code, auth.uid());

    SELECT v_inventory || COALESCE(jsonb_object_agg(key, COALESCE((v_inventory->>key)::int, 0) + value::text::int), '{}'::jsonb)
    INTO v_inventory
    FROM jsonb_each(p_items);

    UPDATE profiles SET yard_inventory = v_inventory WHERE id = p_profile_id;

    RETURN jsonb_build_object('inventory', v_inventory, 'spent', v_total, 'balance', v_balance - v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.buy_yard_items(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buy_yard_items(uuid, jsonb) TO authenticated;

-- ------------------------------------------------------------
-- 院子改版（v2：從空地開始自己買東西）：舊的院子和買過的小木屋材質、院子擴建一次清掉。
-- app_migrations 記下做過了，重跑這個檔案不會再清一次（不會把之後新買的東西清掉）。
-- 星幣交易紀錄保留。
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_migrations (
    name TEXT PRIMARY KEY,
    ran_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.app_migrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_migrations FROM anon, authenticated;

DO $$
DECLARE
    t TEXT;
    v_guards TEXT[];
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.app_migrations WHERE name = 'yard_v2_reset') THEN
        -- 清的是系統整理，不是孩子自己改：暫時關掉孩子密碼鎖的檢查（有裝才關）
        SELECT COALESCE(array_agg(tgname::text), '{}') INTO v_guards
        FROM pg_trigger
        WHERE tgrelid = 'public.profiles'::regclass AND tgname IN ('guard_child_profile_yard', 'guard_child_profile_look');
        FOREACH t IN ARRAY v_guards LOOP
            EXECUTE format('ALTER TABLE public.profiles DISABLE TRIGGER %I', t);
        END LOOP;
        UPDATE public.profiles SET yard_config = NULL WHERE yard_config IS NOT NULL;
        UPDATE public.profiles
        SET owned_cosmetics = ARRAY(
            SELECT item FROM unnest(owned_cosmetics) AS item
            WHERE item NOT LIKE 'cabinWall:%' AND item NOT LIKE 'cabinRoof:%' AND item NOT LIKE 'yard:%'
        )
        WHERE owned_cosmetics && ARRAY['cabinWall:white', 'cabinWall:stone', 'cabinRoof:redtile', 'cabinRoof:moss', 'yard:size28', 'yard:size32'];
        FOREACH t IN ARRAY v_guards LOOP
            EXECUTE format('ALTER TABLE public.profiles ENABLE TRIGGER %I', t);
        END LOOP;
        INSERT INTO public.app_migrations (name) VALUES ('yard_v2_reset');
    END IF;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
