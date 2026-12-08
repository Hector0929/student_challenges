-- ============================================================
-- 管理後台（營運者用，不是家長用）：docs/plans/ADMIN_DASHBOARD_PLAN.md 第一階段
--
-- admins            哪些登入帳號是管理員（只能在 SQL Editor 手動加，見檔尾）
-- admin_audit_log   後台每個查詢家庭、匯出、刪除的紀錄；不能修改、不能刪除
--
-- admin_overview()                       → 家庭數、本週活躍、新註冊、資料庫用量（只有數字，不含個資）
-- admin_find_family(p_email)             → 用家長 Email 找家庭：名稱、建立日期、孩子人數、最後使用、星幣總額
-- admin_export_family(p_family)          → 一個家庭的全部資料（JSON），處理「給我我的資料」
-- admin_delete_family(p_family, p_confirm) → 刪除家庭全部資料和所有成員的登入帳號，處理「刪除我的資料」
-- admin_audit_log_list(p_limit)          → 看後台動作紀錄
--
-- 每個 admin_ 函式第一步都檢查：呼叫的人在 admins 裡，而且這次登入通過兩步驟驗證（JWT 的 aal = aal2）。
-- 網頁裡沒有 service role 金鑰，後台只用一般的 anon 金鑰登入。
--
-- 注意欄位名稱：family_row_filter（add_account_self_service.sql）會用 family_id / user_id / child_id / created_by
-- 找出「屬於某個家庭」的資料來匯出和刪除。這兩張表故意不用這些欄位名稱，
-- 家長自己刪除家庭時才不會去動稽核紀錄（稽核紀錄不能刪，會讓刪除失敗）。
--
-- 執行順序：add_account_self_service.sql 之後。可以重複執行。
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.admins (
    id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    note text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now(),
    -- 不設外鍵：管理員帳號以後被刪掉，紀錄也要留著
    actor uuid NOT NULL,
    actor_email text,
    action text NOT NULL,
    target_family uuid,
    detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- 網頁完全不能直接讀寫這兩張表，只能透過下面的函式
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admins FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_audit_log FROM PUBLIC, anon, authenticated;

-- 稽核紀錄只能新增：任何人（包括資料庫擁有者、service role）都不能修改或刪除
CREATE OR REPLACE FUNCTION public.admin_audit_log_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'admin_audit_log is append-only' USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS admin_audit_log_no_change ON public.admin_audit_log;
CREATE TRIGGER admin_audit_log_no_change
    BEFORE UPDATE OR DELETE ON public.admin_audit_log
    FOR EACH ROW EXECUTE FUNCTION public.admin_audit_log_immutable();

DROP TRIGGER IF EXISTS admin_audit_log_no_truncate ON public.admin_audit_log;
CREATE TRIGGER admin_audit_log_no_truncate
    BEFORE TRUNCATE ON public.admin_audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION public.admin_audit_log_immutable();

-- 確認呼叫的人是管理員、而且這次登入通過兩步驟驗證
CREATE OR REPLACE FUNCTION public.assert_admin()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
BEGIN
    IF v_uid IS NULL OR NOT EXISTS (SELECT 1 FROM admins WHERE id = v_uid) THEN
        RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
    END IF;
    IF coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' THEN
        RAISE EXCEPTION 'mfa required' USING ERRCODE = '42501';
    END IF;
    RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_log(p_action text, p_family uuid, p_detail jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    INSERT INTO admin_audit_log (actor, actor_email, action, target_family, detail)
    VALUES (auth.uid(), (SELECT email FROM auth.users WHERE id = auth.uid()), p_action, p_family, coalesce(p_detail, '{}'::jsonb));
$$;

-- 一個家庭最後一次有動靜的時間：成員登入、星幣異動、任務紀錄、遊戲存檔，取最晚的
CREATE OR REPLACE FUNCTION public.family_last_active(p_family uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    WITH m AS (SELECT id FROM profiles WHERE family_id = p_family)
    SELECT greatest(
        (SELECT max(u.last_sign_in_at) FROM auth.users u WHERE u.id IN (SELECT id FROM m)),
        (SELECT max(s.created_at) FROM star_transactions s WHERE s.user_id IN (SELECT id FROM m)),
        (SELECT max(d.created_at) FROM daily_logs d WHERE d.user_id IN (SELECT id FROM m)),
        (SELECT max(g.updated_at) FROM game_saves g WHERE g.user_id IN (SELECT id FROM m))
    );
$$;

-- 總覽：只有數字。Supabase 免費方案的資料庫上限是 500 MB。
CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM assert_admin();
    RETURN jsonb_build_object(
        'families_total', (SELECT count(*) FROM families),
        'active_families_7d', (SELECT count(*) FROM families f WHERE family_last_active(f.id) >= now() - interval '7 days'),
        'new_families_7d', (SELECT count(*) FROM families WHERE created_at >= now() - interval '7 days'),
        'new_families_30d', (SELECT count(*) FROM families WHERE created_at >= now() - interval '30 days'),
        'children_total', (SELECT count(*) FROM profiles WHERE role = 'child'),
        'auth_users_total', (SELECT count(*) FROM auth.users),
        'db_size_bytes', pg_database_size(current_database()),
        'db_limit_bytes', 500 * 1024 * 1024,
        'generated_at', now()
    );
END;
$$;

-- 用家長 Email 找家庭（完全相同、不分大小寫）。不回傳孩子暱稱。找不到回傳 NULL。
CREATE OR REPLACE FUNCTION public.admin_find_family(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_family uuid;
    v_result jsonb;
BEGIN
    PERFORM assert_admin();

    SELECT p.family_id INTO v_family
    FROM auth.users u JOIN profiles p ON p.id = u.id
    WHERE lower(u.email) = lower(trim(p_email)) AND p.family_id IS NOT NULL
    LIMIT 1;

    -- 記錄找了哪個家庭（不記錄輸入的 Email）
    PERFORM admin_log('find_family', v_family, jsonb_build_object('found', v_family IS NOT NULL));

    IF v_family IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT jsonb_build_object(
        'family_id', f.id,
        'family_name', f.name,
        'created_at', f.created_at,
        'child_count', (SELECT count(*) FROM profiles WHERE family_id = f.id AND role = 'child'),
        'parent_count', (SELECT count(*) FROM profiles WHERE family_id = f.id AND role = 'parent'),
        'last_active_at', family_last_active(f.id),
        'star_total', (SELECT coalesce(sum(get_child_star_balance(p.id)), 0) FROM profiles p WHERE p.family_id = f.id AND p.role = 'child')
    ) INTO v_result
    FROM families f WHERE f.id = v_family;

    RETURN v_result;
END;
$$;

-- 一個家庭的所有資料（和 export_my_family_data 的內容一樣：不含 PIN 雜湊）
CREATE OR REPLACE FUNCTION public.admin_export_family(p_family uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_members uuid[];
    v_result jsonb;
    v_rows jsonb;
    v_filter text;
    t record;
BEGIN
    PERFORM assert_admin();
    IF NOT EXISTS (SELECT 1 FROM families WHERE id = p_family) THEN
        RAISE EXCEPTION 'family not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT array_agg(id) INTO v_members FROM profiles WHERE family_id = p_family;

    v_result := jsonb_build_object(
        'exported_at', now(),
        'families', (SELECT coalesce(jsonb_agg(to_jsonb(f)), '[]') FROM families f WHERE f.id = p_family),
        'profiles', (SELECT coalesce(jsonb_agg(to_jsonb(p) - 'pin_code'), '[]') FROM profiles p WHERE p.family_id = p_family)
    );

    FOR t IN
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
          AND table_name NOT IN ('families', 'profiles', 'parent_pins', 'parent_unlocks', 'admins', 'admin_audit_log')
        ORDER BY table_name
    LOOP
        v_filter := family_row_filter(t.table_name);
        CONTINUE WHEN v_filter IS NULL;
        EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(x)), ''[]'') FROM public.%I x WHERE %s', t.table_name, v_filter)
            INTO v_rows USING p_family, v_members;
        v_result := v_result || jsonb_build_object(t.table_name, v_rows);
    END LOOP;

    PERFORM admin_log('export_family', p_family);
    RETURN v_result;
END;
$$;

-- 刪除一個家庭：p_confirm 要等於家庭名稱。回傳家長的 Email，讓後台寄確認信。
CREATE OR REPLACE FUNCTION public.admin_delete_family(p_family uuid, p_confirm text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_name text;
    v_members uuid[];
    v_emails text[];
    v_children int;
    v_filter text;
    t record;
BEGIN
    PERFORM assert_admin();

    SELECT name INTO v_name FROM families WHERE id = p_family;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'family not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_confirm IS NULL OR trim(p_confirm) <> trim(v_name) THEN
        RAISE EXCEPTION 'confirmation does not match family name' USING ERRCODE = '22023';
    END IF;

    SELECT array_agg(id), count(*) FILTER (WHERE role = 'child')
    INTO v_members, v_children
    FROM profiles WHERE family_id = p_family;
    v_members := coalesce(v_members, '{}');

    -- 不讓後台把管理員自己的帳號刪掉（要刪請到 SQL Editor 先移出 admins）
    IF EXISTS (SELECT 1 FROM admins WHERE id = ANY (v_members)) THEN
        RAISE EXCEPTION 'family contains an admin account' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(array_agg(email ORDER BY email), '{}') INTO v_emails
    FROM auth.users WHERE id = ANY (v_members) AND email IS NOT NULL;

    -- 先記錄（和刪除在同一個交易裡：刪除失敗，紀錄也不會留下）
    PERFORM admin_log('delete_family', p_family,
        jsonb_build_object('child_count', v_children, 'login_accounts', cardinality(v_emails)));

    FOR t IN
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
          AND table_name NOT IN ('families', 'profiles', 'parent_pins', 'parent_unlocks', 'admins', 'admin_audit_log')
        ORDER BY table_name
    LOOP
        v_filter := family_row_filter(t.table_name);
        CONTINUE WHEN v_filter IS NULL;
        EXECUTE format('DELETE FROM public.%I WHERE %s', t.table_name, v_filter) USING p_family, v_members;
    END LOOP;

    DELETE FROM profiles WHERE family_id = p_family;
    DELETE FROM families WHERE id = p_family;
    -- 這個家所有成員的登入帳號（PIN 雜湊、解鎖紀錄、登入 session 會跟著刪除）
    DELETE FROM auth.users WHERE id = ANY (v_members);

    RETURN jsonb_build_object('family_name', v_name, 'emails', to_jsonb(v_emails));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_audit_log_list(p_limit int DEFAULT 200)
RETURNS SETOF public.admin_audit_log
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM assert_admin();
    RETURN QUERY
        SELECT * FROM admin_audit_log
        ORDER BY at DESC, id DESC
        LIMIT least(greatest(coalesce(p_limit, 200), 1), 1000);
END;
$$;

-- 內部用的函式，網頁不能直接呼叫
REVOKE ALL ON FUNCTION public.admin_audit_log_immutable() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_log(text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.family_last_active(uuid) FROM PUBLIC, anon, authenticated;

-- 後台呼叫的函式：登入的人都能呼叫，但第一步就會被 assert_admin 擋下
REVOKE ALL ON FUNCTION public.admin_overview() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_find_family(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_export_family(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_family(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_audit_log_list(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_find_family(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_export_family(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_family(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_audit_log_list(int) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 把一個登入帳號設成管理員（建議用專門的帳號，不要用自己家的家長帳號）：
--   INSERT INTO public.admins (id, note)
--   SELECT id, '營運者' FROM auth.users WHERE email = '你的管理員信箱'
--   ON CONFLICT (id) DO NOTHING;
-- 第一次登入後台時會要求設定驗證器 App（兩步驟驗證）。
-- ------------------------------------------------------------
