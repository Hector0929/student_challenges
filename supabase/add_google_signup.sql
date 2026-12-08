-- ============================================================
-- Google 註冊
--
-- 1. 註冊觸發器 handle_new_user：只有「Email 註冊表單」送來的 family_name / name 才拿來建家庭和稱呼。
--    用 Google 登入時，Supabase 會把 Google 帳號的資料放進 raw_user_meta_data，
--    裡面的 name 是家長的真實姓名、family_name 可能是「姓氏」，都不是我們要的，所以不用：
--    只建家長資料（稱呼先用「家長」），不建家庭。
--    判斷方式：app_metadata.provider 不是 email，或 user_metadata 有 Google 等第三方登入一定會帶的 iss / provider_id。
-- 2. create_my_family(p_family_name, p_parent_name)：還沒有家庭的家長（Google 第一次登入）
--    在「設定家庭」畫面建立自己的家庭。已經有家庭就拒絕。
--
-- 執行順序：最後執行即可。可以重複執行。
-- ============================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    new_family_id uuid;
    v_family_name text;
    v_parent_name text;
BEGIN
    -- Email 表單註冊：provider 是 email，而且資料裡沒有第三方登入才有的 iss / provider_id
    IF coalesce(new.raw_app_meta_data ->> 'provider', 'email') = 'email'
       AND NOT (coalesce(new.raw_user_meta_data, '{}'::jsonb) ?| ARRAY['iss', 'provider_id']) THEN
        v_family_name := nullif(trim(new.raw_user_meta_data ->> 'family_name'), '');
        v_parent_name := nullif(trim(new.raw_user_meta_data ->> 'name'), '');
    END IF;

    INSERT INTO public.profiles (id, role, name, pin_code, created_at)
    VALUES (new.id, 'parent', coalesce(v_parent_name, '家長'), '0000', now());

    IF v_family_name IS NOT NULL THEN
        INSERT INTO public.families (name, created_by)
        VALUES (v_family_name, new.id)
        RETURNING id INTO new_family_id;

        UPDATE public.profiles
        SET family_id = new_family_id, is_family_admin = true
        WHERE id = new.id;
    END IF;

    RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_my_family(p_family_name text, p_parent_name text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_family_name text := trim(coalesce(p_family_name, ''));
    v_parent_name text := coalesce(nullif(trim(p_parent_name), ''), '家長');
    v_profile profiles%ROWTYPE;
    v_family uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;
    IF char_length(v_family_name) = 0 OR char_length(v_family_name) > 40 THEN
        RAISE EXCEPTION 'family name must be 1-40 characters' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_parent_name) > 20 THEN
        RAISE EXCEPTION 'parent name must be at most 20 characters' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_profile FROM profiles WHERE id = v_uid FOR UPDATE;
    IF FOUND THEN
        IF v_profile.role <> 'parent' THEN
            RAISE EXCEPTION 'only a parent account can create a family' USING ERRCODE = '42501';
        END IF;
        IF v_profile.family_id IS NOT NULL THEN
            RAISE EXCEPTION 'family already exists' USING ERRCODE = '23505';
        END IF;
    ELSE
        -- 正常情況觸發器已經建好家長資料；萬一沒有就補上
        INSERT INTO profiles (id, role, name, pin_code, created_at)
        VALUES (v_uid, 'parent', v_parent_name, '0000', now());
    END IF;

    INSERT INTO families (name, created_by)
    VALUES (v_family_name, v_uid)
    RETURNING id INTO v_family;

    UPDATE profiles
    SET family_id = v_family, is_family_admin = true, name = v_parent_name
    WHERE id = v_uid;

    RETURN v_family;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_my_family(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_my_family(text, text) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
