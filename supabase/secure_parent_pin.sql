-- ============================================================
-- 家長 PIN 加密存放＋家長模式在伺服器上解鎖
--
-- A. PIN 不再明碼放在 profiles.pin_code（孩子的畫面讀得到）：
--    改成 bcrypt 雜湊放在 parent_pins，任何人都讀不到；
--    只能透過 verify_parent_pin() 驗證，連續輸錯 5 次鎖 15 分鐘。
-- B. 孩子和家長共用同一個登入，資料庫原本分不出誰是家長。
--    現在輸對 PIN 後，伺服器記住「這個登入裝置已解鎖家長模式」（parent_unlocks，
--    依登入的 session 分開，2 小時沒動作就失效）；
--    核准任務、調整星幣、改設定、管理孩子等家長才能做的事，都要先解鎖。
--
-- 執行順序：先在 Supabase SQL Editor 跑這個檔，再部署新版網站。
-- 整個檔案在一個交易裡，中途出錯會全部還原。
-- ============================================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------
-- 1. 資料表：開啟 RLS 但不給任何 policy → 網頁讀寫不到，只能透過下面的函式
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.parent_pins (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    pin_hash text NOT NULL,
    failed_attempts int NOT NULL DEFAULT 0,
    locked_until timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.parent_unlocks (
    session_id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    unlocked_until timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS parent_unlocks_user_idx ON public.parent_unlocks(user_id);

ALTER TABLE public.parent_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_unlocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_pins FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.parent_unlocks FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- 2. 把舊的明碼 PIN 轉成雜湊，然後清掉明碼
--    （0000 是舊的預設值，不轉；這些家長下次進家長模式會被要求設定新 PIN）
-- ------------------------------------------------------------
INSERT INTO public.parent_pins (user_id, pin_hash)
SELECT p.id, extensions.crypt(trim(p.pin_code), extensions.gen_salt('bf', 8))
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.role = 'parent'
  AND p.pin_code IS NOT NULL
  AND trim(p.pin_code) <> ''
  AND trim(p.pin_code) <> '0000'
ON CONFLICT (user_id) DO NOTHING;

UPDATE public.profiles SET pin_code = NULL WHERE pin_code IS NOT NULL;

-- 之後不管誰（舊版網頁、註冊觸發器的預設 0000）寫進 pin_code，都會被清成 NULL
CREATE OR REPLACE FUNCTION public.strip_legacy_pin_code()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.pin_code := NULL;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS strip_legacy_pin_code ON public.profiles;
CREATE TRIGGER strip_legacy_pin_code
    BEFORE INSERT OR UPDATE OF pin_code ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.strip_legacy_pin_code();

-- ------------------------------------------------------------
-- 3. 函式
-- ------------------------------------------------------------

-- 目前這個登入（裝置）的 session id；每台裝置登入都不一樣
CREATE OR REPLACE FUNCTION public.current_auth_session_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT nullif(auth.jwt() ->> 'session_id', '')::uuid;
$$;

-- 家長模式是否已解鎖：還沒設定 PIN（新家庭，會被強制設定）或這個裝置輸對過 PIN 且還沒過期
CREATE OR REPLACE FUNCTION public.is_parent_unlocked()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT auth.uid() IS NOT NULL AND (
        NOT EXISTS (SELECT 1 FROM parent_pins WHERE user_id = auth.uid())
        OR EXISTS (
            SELECT 1 FROM parent_unlocks
            WHERE session_id = current_auth_session_id()
              AND user_id = auth.uid()
              AND unlocked_until > now()
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.assert_parent_unlocked()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_parent_unlocked() THEN
        RAISE EXCEPTION 'parent pin required' USING ERRCODE = '42501';
    END IF;
END;
$$;

-- 狀態：有沒有設定 PIN、這台裝置是否解鎖、是否因輸錯太多次被鎖住。
-- p_touch = true 時，已解鎖就再延長 2 小時（家長模式開著時網頁會定期呼叫）。
CREATE OR REPLACE FUNCTION public.parent_pin_status(p_touch boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_sid uuid := current_auth_session_id();
    v_pin parent_pins%ROWTYPE;
    v_until timestamptz;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_pin FROM parent_pins WHERE user_id = v_uid;

    DELETE FROM parent_unlocks WHERE user_id = v_uid AND unlocked_until <= now();

    IF p_touch THEN
        UPDATE parent_unlocks SET unlocked_until = now() + interval '2 hours'
        WHERE session_id = v_sid AND user_id = v_uid
        RETURNING unlocked_until INTO v_until;
    ELSE
        SELECT unlocked_until INTO v_until FROM parent_unlocks WHERE session_id = v_sid AND user_id = v_uid;
    END IF;

    RETURN jsonb_build_object(
        'has_pin', v_pin.user_id IS NOT NULL,
        'unlocked', v_pin.user_id IS NULL OR v_until IS NOT NULL,
        'locked_until', CASE WHEN v_pin.locked_until > now() THEN v_pin.locked_until END
    );
END;
$$;

-- 驗證 PIN。輸錯不丟錯誤（丟錯誤會把「輸錯次數＋1」一起還原），改用回傳值告知結果：
--   { ok: true }                                   → 這台裝置解鎖 2 小時
--   { ok: false, attempts_left: n }                → PIN 錯誤
--   { ok: false, locked_until: '...' }             → 輸錯太多次，暫時鎖住
CREATE OR REPLACE FUNCTION public.verify_parent_pin(p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_sid uuid := current_auth_session_id();
    v_pin parent_pins%ROWTYPE;
    v_max constant int := 5;
BEGIN
    IF v_uid IS NULL OR v_sid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_pin FROM parent_pins WHERE user_id = v_uid FOR UPDATE;

    IF v_pin.user_id IS NOT NULL THEN
        IF v_pin.locked_until > now() THEN
            RETURN jsonb_build_object('ok', false, 'locked_until', v_pin.locked_until);
        END IF;

        IF p_pin IS NULL OR extensions.crypt(trim(p_pin), v_pin.pin_hash) <> v_pin.pin_hash THEN
            IF v_pin.failed_attempts + 1 >= v_max THEN
                UPDATE parent_pins
                SET failed_attempts = 0, locked_until = now() + interval '15 minutes'
                WHERE user_id = v_uid
                RETURNING locked_until INTO v_pin.locked_until;
                RETURN jsonb_build_object('ok', false, 'locked_until', v_pin.locked_until);
            END IF;
            UPDATE parent_pins SET failed_attempts = failed_attempts + 1 WHERE user_id = v_uid;
            RETURN jsonb_build_object('ok', false, 'attempts_left', v_max - v_pin.failed_attempts - 1);
        END IF;

        UPDATE parent_pins SET failed_attempts = 0, locked_until = NULL WHERE user_id = v_uid;
    END IF;

    INSERT INTO parent_unlocks (session_id, user_id, unlocked_until)
    VALUES (v_sid, v_uid, now() + interval '2 hours')
    ON CONFLICT (session_id) DO UPDATE SET user_id = EXCLUDED.user_id, unlocked_until = EXCLUDED.unlocked_until;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- 設定或更改 PIN：必須已解鎖（或還沒設定過 PIN）。設定完這台裝置保持解鎖。
CREATE OR REPLACE FUNCTION public.set_parent_pin(p_new_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_sid uuid := current_auth_session_id();
    v_new text := trim(coalesce(p_new_pin, ''));
BEGIN
    IF v_uid IS NULL OR v_sid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND role = 'parent') THEN
        RAISE EXCEPTION 'only the parent account can set a pin' USING ERRCODE = '42501';
    END IF;
    PERFORM assert_parent_unlocked();
    IF v_new !~ '^\d{4}$' OR v_new = '0000' THEN
        RAISE EXCEPTION 'invalid pin' USING ERRCODE = '22023';
    END IF;

    INSERT INTO parent_pins (user_id, pin_hash, failed_attempts, locked_until, updated_at)
    VALUES (v_uid, extensions.crypt(v_new, extensions.gen_salt('bf', 8)), 0, NULL, now())
    ON CONFLICT (user_id) DO UPDATE
        SET pin_hash = EXCLUDED.pin_hash, failed_attempts = 0, locked_until = NULL, updated_at = now();

    INSERT INTO parent_unlocks (session_id, user_id, unlocked_until)
    VALUES (v_sid, v_uid, now() + interval '2 hours')
    ON CONFLICT (session_id) DO UPDATE SET user_id = EXCLUDED.user_id, unlocked_until = EXCLUDED.unlocked_until;
END;
$$;

-- 登出家長模式：這台裝置要重新輸入 PIN
CREATE OR REPLACE FUNCTION public.lock_parent_mode()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    DELETE FROM parent_unlocks WHERE user_id = auth.uid() AND session_id = current_auth_session_id();
$$;

-- ------------------------------------------------------------
-- 4. 只有家長能做的事：加上「必須已解鎖」的限制（RESTRICTIVE policy 和原本的家庭隔離規則同時成立）
-- ------------------------------------------------------------

-- 任務紀錄：孩子可以完成、取消完成；改成「已核准」或改動已核准的紀錄要家長
DROP POLICY IF EXISTS "Parent unlock: verify logs (insert)" ON public.daily_logs;
CREATE POLICY "Parent unlock: verify logs (insert)" ON public.daily_logs AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (status <> 'verified' OR is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: verify logs (update)" ON public.daily_logs;
CREATE POLICY "Parent unlock: verify logs (update)" ON public.daily_logs AS RESTRICTIVE
    FOR UPDATE TO authenticated
    USING (status <> 'verified' OR is_parent_unlocked())
    WITH CHECK (status <> 'verified' OR is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: verify logs (delete)" ON public.daily_logs;
CREATE POLICY "Parent unlock: verify logs (delete)" ON public.daily_logs AS RESTRICTIVE
    FOR DELETE TO authenticated USING (status <> 'verified' OR is_parent_unlocked());

-- 任務：孩子只能新增「待審核的願望任務」；其他新增、修改、刪除要家長
DROP POLICY IF EXISTS "Parent unlock: quests (insert)" ON public.quests;
CREATE POLICY "Parent unlock: quests (insert)" ON public.quests AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (status = 'pending' OR is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: quests (update)" ON public.quests;
CREATE POLICY "Parent unlock: quests (update)" ON public.quests AS RESTRICTIVE
    FOR UPDATE TO authenticated USING (is_parent_unlocked()) WITH CHECK (is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: quests (delete)" ON public.quests;
CREATE POLICY "Parent unlock: quests (delete)" ON public.quests AS RESTRICTIVE
    FOR DELETE TO authenticated USING (is_parent_unlocked());

-- 任務指派：孩子只能指派自己剛許的願望（待審核任務）
DROP POLICY IF EXISTS "Parent unlock: assignments (insert)" ON public.quest_assignments;
CREATE POLICY "Parent unlock: assignments (insert)" ON public.quest_assignments AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (
        is_parent_unlocked()
        OR EXISTS (SELECT 1 FROM quests q WHERE q.id = quest_assignments.quest_id AND q.status = 'pending')
    );
DROP POLICY IF EXISTS "Parent unlock: assignments (update)" ON public.quest_assignments;
CREATE POLICY "Parent unlock: assignments (update)" ON public.quest_assignments AS RESTRICTIVE
    FOR UPDATE TO authenticated USING (is_parent_unlocked()) WITH CHECK (is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: assignments (delete)" ON public.quest_assignments;
CREATE POLICY "Parent unlock: assignments (delete)" ON public.quest_assignments AS RESTRICTIVE
    FOR DELETE TO authenticated USING (
        is_parent_unlocked()
        OR EXISTS (SELECT 1 FROM quests q WHERE q.id = quest_assignments.quest_id AND q.status = 'pending')
    );

-- 星幣：孩子玩遊戲、存錢會有 earn / spend；家長手動調整（adjustment / correction）要解鎖
DROP POLICY IF EXISTS "Parent unlock: star adjustments" ON public.star_transactions;
CREATE POLICY "Parent unlock: star adjustments" ON public.star_transactions AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (type IN ('earn', 'spend') OR is_parent_unlocked());

-- 家庭成員：註冊時建立自己的檔案照常；新增孩子、改名、刪除要家長
-- （孩子換頭像、布置房間走 set_avatar_config / set_room_config 函式，不受影響）
DROP POLICY IF EXISTS "Parent unlock: profiles (insert)" ON public.profiles;
CREATE POLICY "Parent unlock: profiles (insert)" ON public.profiles AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (id = auth.uid() OR is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: profiles (update)" ON public.profiles;
CREATE POLICY "Parent unlock: profiles (update)" ON public.profiles AS RESTRICTIVE
    FOR UPDATE TO authenticated USING (is_parent_unlocked()) WITH CHECK (is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: profiles (delete)" ON public.profiles;
CREATE POLICY "Parent unlock: profiles (delete)" ON public.profiles AS RESTRICTIVE
    FOR DELETE TO authenticated USING (is_parent_unlocked());

DROP POLICY IF EXISTS "Parent unlock: families (update)" ON public.families;
CREATE POLICY "Parent unlock: families (update)" ON public.families AS RESTRICTIVE
    FOR UPDATE TO authenticated USING (is_parent_unlocked()) WITH CHECK (is_parent_unlocked());
DROP POLICY IF EXISTS "Parent unlock: families (delete)" ON public.families;
CREATE POLICY "Parent unlock: families (delete)" ON public.families AS RESTRICTIVE
    FOR DELETE TO authenticated USING (is_parent_unlocked());

-- 家長設定類的資料表：新增、修改、刪除都要解鎖（孩子照常讀得到）
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['family_settings', 'family_bank_settings', 'family_exchange_rates', 'monster_shop_items', 'custom_sentences']
    LOOP
        IF to_regclass('public.' || t) IS NULL THEN
            CONTINUE;
        END IF;
        EXECUTE format('DROP POLICY IF EXISTS "Parent unlock: insert" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Parent unlock: insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (is_parent_unlocked())', t);
        EXECUTE format('DROP POLICY IF EXISTS "Parent unlock: update" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Parent unlock: update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (is_parent_unlocked()) WITH CHECK (is_parent_unlocked())', t);
        EXECUTE format('DROP POLICY IF EXISTS "Parent unlock: delete" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Parent unlock: delete" ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (is_parent_unlocked())', t);
    END LOOP;
END;
$$;

-- ------------------------------------------------------------
-- 5. 家長才能呼叫的函式：一開始先檢查解鎖
-- ------------------------------------------------------------
DO $$
DECLARE
    f record;
    v_def text;
BEGIN
    FOR f IN
        SELECT p.oid
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN ('approve_exchange_request', 'reject_exchange_request', 'set_child_grade')
    LOOP
        v_def := pg_get_functiondef(f.oid);
        IF position('assert_parent_unlocked' IN v_def) > 0 THEN
            CONTINUE;
        END IF;
        IF position('BEGIN' IN v_def) = 0 THEN
            RAISE EXCEPTION 'cannot add parent check to %', f.oid::regprocedure;
        END IF;
        -- 在函式本體第一個 BEGIN 後面插入檢查
        v_def := regexp_replace(v_def, '\mBEGIN\M', E'BEGIN\n    PERFORM public.assert_parent_unlocked();', '');
        EXECUTE v_def;
    END LOOP;
END;
$$;

-- ------------------------------------------------------------
-- 6. 權限：沒登入的人不能呼叫；登入的家庭可以
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.is_parent_unlocked() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assert_parent_unlocked() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.parent_pin_status(boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_parent_pin(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_parent_pin(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lock_parent_mode() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_auth_session_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.strip_legacy_pin_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_parent_unlocked() TO authenticated;
GRANT EXECUTE ON FUNCTION public.assert_parent_unlocked() TO authenticated;
GRANT EXECUTE ON FUNCTION public.parent_pin_status(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_parent_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_parent_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lock_parent_mode() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_auth_session_id() TO authenticated;

COMMIT;
