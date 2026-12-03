-- ============================================================
-- 家長自助：下載我家的資料、刪除整個家庭帳號（隱私權政策承諾的「查詢、刪除」權利）
--
-- export_my_family_data()          → 一個 JSON，包含家庭所有資料表裡屬於這個家庭的資料
-- delete_my_family(p_confirm text) → 刪除家庭所有資料和家長的登入帳號，無法復原
--
-- 兩個都要「家長模式已解鎖」（輸入過 PIN，見 secure_parent_pin.sql），而且只有家長本人的帳號能呼叫。
-- 哪些資料屬於這個家庭：有 family_id 的看 family_id；有 user_id / child_id / created_by 的看是不是這個家的成員。
-- 之後新增的資料表只要有這些欄位，就會自動包含在匯出和刪除裡。
-- ============================================================
BEGIN;

-- 依欄位判斷某張表裡「屬於這個家庭」的條件；沒有可判斷的欄位就回傳 NULL（例如全站共用的 tower_events）
CREATE OR REPLACE FUNCTION public.family_row_filter(p_table text)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
    v_parts text[] := '{}';
    v_col text;
BEGIN
    FOR v_col IN
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = p_table
          AND column_name IN ('family_id', 'user_id', 'child_id', 'created_by')
    LOOP
        IF v_col = 'family_id' THEN
            v_parts := v_parts || format('%I = $1', v_col);
        ELSE
            v_parts := v_parts || format('%I = ANY($2)', v_col);
        END IF;
    END LOOP;
    IF array_length(v_parts, 1) IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN array_to_string(v_parts, ' OR ');
END;
$$;

-- 確認呼叫的人是家長本人、已解鎖，回傳家庭 id
CREATE OR REPLACE FUNCTION public.assert_family_owner()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_family uuid;
BEGIN
    SELECT family_id INTO v_family FROM profiles WHERE id = auth.uid() AND role = 'parent';
    IF v_family IS NULL THEN
        RAISE EXCEPTION 'only the parent account can do this' USING ERRCODE = '42501';
    END IF;
    PERFORM assert_parent_unlocked();
    RETURN v_family;
END;
$$;

CREATE OR REPLACE FUNCTION public.export_my_family_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_family uuid := assert_family_owner();
    v_members uuid[];
    v_result jsonb;
    v_rows jsonb;
    v_filter text;
    t record;
BEGIN
    SELECT array_agg(id) INTO v_members FROM profiles WHERE family_id = v_family;

    v_result := jsonb_build_object(
        'exported_at', now(),
        'families', (SELECT coalesce(jsonb_agg(to_jsonb(f)), '[]') FROM families f WHERE f.id = v_family),
        'profiles', (SELECT coalesce(jsonb_agg(to_jsonb(p) - 'pin_code'), '[]') FROM profiles p WHERE p.family_id = v_family)
    );

    FOR t IN
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
          AND table_name NOT IN ('families', 'profiles', 'parent_pins', 'parent_unlocks')
        ORDER BY table_name
    LOOP
        v_filter := family_row_filter(t.table_name);
        CONTINUE WHEN v_filter IS NULL;
        EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(x)), ''[]'') FROM public.%I x WHERE %s', t.table_name, v_filter)
            INTO v_rows USING v_family, v_members;
        v_result := v_result || jsonb_build_object(t.table_name, v_rows);
    END LOOP;

    RETURN v_result;
END;
$$;

-- p_confirm 要等於家庭名稱，避免誤觸
CREATE OR REPLACE FUNCTION public.delete_my_family(p_confirm text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_family uuid := assert_family_owner();
    v_name text;
    v_members uuid[];
    v_filter text;
    t record;
BEGIN
    SELECT name INTO v_name FROM families WHERE id = v_family;
    IF p_confirm IS NULL OR trim(p_confirm) <> trim(v_name) THEN
        RAISE EXCEPTION 'confirmation does not match family name' USING ERRCODE = '22023';
    END IF;

    SELECT array_agg(id) INTO v_members FROM profiles WHERE family_id = v_family;

    -- 先刪掉其他資料表裡這個家庭的資料（任務會連帶刪掉任務紀錄和指派）
    FOR t IN
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
          AND table_name NOT IN ('families', 'profiles', 'parent_pins', 'parent_unlocks')
        ORDER BY table_name
    LOOP
        v_filter := family_row_filter(t.table_name);
        CONTINUE WHEN v_filter IS NULL;
        EXECUTE format('DELETE FROM public.%I WHERE %s', t.table_name, v_filter) USING v_family, v_members;
    END LOOP;

    DELETE FROM profiles WHERE family_id = v_family OR id = v_uid;
    DELETE FROM families WHERE id = v_family;
    -- 最後刪掉登入帳號（PIN 雜湊、解鎖紀錄、登入 session 會跟著刪除）
    DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.family_row_filter(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_family_owner() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.export_my_family_data() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_my_family(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_my_family_data() TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_my_family(text) TO authenticated;

COMMIT;
