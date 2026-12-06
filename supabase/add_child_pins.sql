-- ============================================================
-- 孩子的密碼保護：家人可以參觀，但不能幫別人玩、花別人的星幣、幫別人交任務
--
-- 全家共用一個登入，資料庫原本分不出現在是哪個孩子在按。
-- 做法和家長 PIN（secure_parent_pin.sql）一樣：
--   A. 家長在「管理孩子」幫孩子設定密碼（4 位數字，或依序點 3 個圖案），只存雜湊。
--      沒設定密碼的孩子和以前一樣，不受影響（預設關閉）。
--   B. 孩子輸對密碼後，伺服器記住「這台裝置（登入 session）現在是這個孩子」，
--      一台裝置同時只會解鎖一個孩子，閒置 1 小時失效。
--   C. 有密碼的孩子：星幣進出、交任務、申請兌換，都要「這台裝置解鎖的是他」
--      或「這台裝置已解鎖家長模式」才可以。看資料不受影響，所以可以參觀。
--
-- 執行順序：先在 Supabase SQL Editor 跑這個檔，再部署新版網站。
-- 整個檔案在一個交易裡，中途出錯會全部還原。可以重複執行。
-- ============================================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------
-- 1. 資料表：開啟 RLS 但不給任何 policy → 網頁讀寫不到，只能透過下面的函式
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.child_pins (
    child_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('digits', 'picture')),
    pin_hash text NOT NULL,
    failed_attempts int NOT NULL DEFAULT 0,
    locked_until timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.child_unlocks (
    session_id uuid PRIMARY KEY,
    child_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    unlocked_until timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS child_unlocks_child_idx ON public.child_unlocks(child_id);

ALTER TABLE public.child_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_unlocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_pins FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.child_unlocks FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- 2. 檢查
-- ------------------------------------------------------------

-- 這台裝置真的輸過家長 PIN（不含「還沒設定 PIN 所以算解鎖」的情況）
CREATE OR REPLACE FUNCTION public.parent_session_unlocked()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM parent_unlocks
        WHERE session_id = current_auth_session_id()
          AND user_id = auth.uid()
          AND unlocked_until > now()
    );
$$;

-- 現在可以改這個孩子的東西嗎？
--   沒設定密碼的孩子（或不是孩子）→ 可以
--   伺服器自己（管理員、排程，沒有登入者）→ 可以
--   這台裝置解鎖的是這個孩子，或這台裝置在家長模式 → 可以
CREATE OR REPLACE FUNCTION public.is_child_unlocked(p_child_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT p_child_id IS NULL
        OR auth.uid() IS NULL
        OR NOT EXISTS (SELECT 1 FROM child_pins WHERE child_id = p_child_id)
        OR EXISTS (
            SELECT 1 FROM child_unlocks
            WHERE session_id = current_auth_session_id()
              AND child_id = p_child_id
              AND unlocked_until > now()
        )
        OR parent_session_unlocked();
$$;

CREATE OR REPLACE FUNCTION public.assert_child_unlocked(p_child_id uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_child_unlocked(p_child_id) THEN
        RAISE EXCEPTION 'child pin required' USING ERRCODE = '42501';
    END IF;
END;
$$;

-- ------------------------------------------------------------
-- 3. 網頁用的函式
-- ------------------------------------------------------------

-- 全家哪些孩子有密碼保護（只回傳種類，不回傳密碼），以及這台裝置目前解鎖的是誰
CREATE OR REPLACE FUNCTION public.family_child_locks()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid uuid := auth.uid();
    v_family uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;
    SELECT family_id INTO v_family FROM profiles WHERE id = v_uid;

    RETURN jsonb_build_object(
        'locks', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'child_id', cp.child_id,
                'kind', cp.kind,
                'locked_until', CASE WHEN cp.locked_until > now() THEN cp.locked_until END
            ))
            FROM child_pins cp
            JOIN profiles p ON p.id = cp.child_id
            WHERE p.family_id = v_family
        ), '[]'::jsonb),
        'unlocked_child', (
            SELECT cu.child_id FROM child_unlocks cu
            JOIN profiles p ON p.id = cu.child_id
            WHERE cu.session_id = current_auth_session_id()
              AND cu.unlocked_until > now()
              AND p.family_id = v_family
        )
    );
END;
$$;

-- 這台裝置是否還解鎖著這個孩子；p_touch = true 時順便延長 1 小時（孩子畫面開著時定期呼叫）
CREATE OR REPLACE FUNCTION public.child_unlock_status(p_child_id uuid, p_touch boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sid uuid := current_auth_session_id();
    v_protected boolean;
    v_found boolean := false;
BEGIN
    PERFORM assert_my_family_profile(p_child_id);
    v_protected := EXISTS (SELECT 1 FROM child_pins WHERE child_id = p_child_id);

    DELETE FROM child_unlocks WHERE child_id = p_child_id AND unlocked_until <= now();

    IF p_touch THEN
        UPDATE child_unlocks SET unlocked_until = now() + interval '1 hour'
        WHERE session_id = v_sid AND child_id = p_child_id;
        v_found := FOUND;
    ELSE
        v_found := EXISTS (SELECT 1 FROM child_unlocks WHERE session_id = v_sid AND child_id = p_child_id);
    END IF;

    RETURN jsonb_build_object('protected', v_protected, 'unlocked', NOT v_protected OR v_found);
END;
$$;

-- 孩子輸入自己的密碼。輸錯不丟錯誤（丟錯誤會把「輸錯次數＋1」一起還原），改用回傳值：
--   { ok: true }                         → 這台裝置解鎖這個孩子（原本解鎖的其他孩子會被換掉）
--   { ok: false, attempts_left: n }      → 密碼錯誤
--   { ok: false, locked_until: '...' }   → 輸錯 5 次，鎖 5 分鐘
CREATE OR REPLACE FUNCTION public.verify_child_pin(p_child_id uuid, p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_sid uuid := current_auth_session_id();
    v_pin child_pins%ROWTYPE;
    v_max constant int := 5;
BEGIN
    IF auth.uid() IS NULL OR v_sid IS NULL THEN
        RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
    END IF;
    PERFORM assert_my_family_profile(p_child_id);

    SELECT * INTO v_pin FROM child_pins WHERE child_id = p_child_id FOR UPDATE;

    IF v_pin.child_id IS NOT NULL THEN
        IF v_pin.locked_until > now() THEN
            RETURN jsonb_build_object('ok', false, 'locked_until', v_pin.locked_until);
        END IF;

        IF p_pin IS NULL OR extensions.crypt(trim(p_pin), v_pin.pin_hash) <> v_pin.pin_hash THEN
            IF v_pin.failed_attempts + 1 >= v_max THEN
                UPDATE child_pins
                SET failed_attempts = 0, locked_until = now() + interval '5 minutes'
                WHERE child_id = p_child_id
                RETURNING locked_until INTO v_pin.locked_until;
                RETURN jsonb_build_object('ok', false, 'locked_until', v_pin.locked_until);
            END IF;
            UPDATE child_pins SET failed_attempts = failed_attempts + 1 WHERE child_id = p_child_id;
            RETURN jsonb_build_object('ok', false, 'attempts_left', v_max - v_pin.failed_attempts - 1);
        END IF;

        UPDATE child_pins SET failed_attempts = 0, locked_until = NULL WHERE child_id = p_child_id;
    END IF;

    INSERT INTO child_unlocks (session_id, child_id, unlocked_until)
    VALUES (v_sid, p_child_id, now() + interval '1 hour')
    ON CONFLICT (session_id) DO UPDATE SET child_id = EXCLUDED.child_id, unlocked_until = EXCLUDED.unlocked_until;

    RETURN jsonb_build_object('ok', true);
END;
$$;

-- 離開孩子畫面、換人：這台裝置不再解鎖任何孩子
CREATE OR REPLACE FUNCTION public.lock_child_session()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    DELETE FROM child_unlocks WHERE session_id = current_auth_session_id();
$$;

-- 家長設定孩子的密碼：digits＝4 位數字；picture＝依序點 3 個圖案（每個是 1～9，存成像 '418' 的字串）
CREATE OR REPLACE FUNCTION public.set_child_pin(p_child_id uuid, p_kind text, p_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_pin text := trim(coalesce(p_pin, ''));
BEGIN
    PERFORM assert_parent_unlocked();
    PERFORM assert_my_family_profile(p_child_id);
    IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_child_id AND role = 'child') THEN
        RAISE EXCEPTION 'not a child profile' USING ERRCODE = '42501';
    END IF;
    IF NOT (
        (p_kind = 'digits' AND v_pin ~ '^\d{4}$')
        OR (p_kind = 'picture' AND v_pin ~ '^[1-9]{3}$')
    ) THEN
        RAISE EXCEPTION 'invalid pin' USING ERRCODE = '22023';
    END IF;

    INSERT INTO child_pins (child_id, kind, pin_hash, failed_attempts, locked_until, updated_at)
    VALUES (p_child_id, p_kind, extensions.crypt(v_pin, extensions.gen_salt('bf', 8)), 0, NULL, now())
    ON CONFLICT (child_id) DO UPDATE
        SET kind = EXCLUDED.kind, pin_hash = EXCLUDED.pin_hash, failed_attempts = 0, locked_until = NULL, updated_at = now();
END;
$$;

-- 家長關掉孩子的密碼保護
CREATE OR REPLACE FUNCTION public.clear_child_pin(p_child_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM assert_parent_unlocked();
    PERFORM assert_my_family_profile(p_child_id);
    DELETE FROM child_pins WHERE child_id = p_child_id;
    DELETE FROM child_unlocks WHERE child_id = p_child_id;
END;
$$;

-- ------------------------------------------------------------
-- 4. 有密碼的孩子：要解鎖才能改
-- ------------------------------------------------------------

-- 星幣：所有進出（遊戲獎勵、付費、商店、骰子、銀行、家長調整）最後都會新增一筆 star_transactions，
-- 在這裡一次擋住。函式是 SECURITY DEFINER 也一樣會觸發。
CREATE OR REPLACE FUNCTION public.guard_child_star_transaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM assert_child_unlocked(NEW.user_id);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_child_star_transaction ON public.star_transactions;
CREATE TRIGGER guard_child_star_transaction
    BEFORE INSERT ON public.star_transactions
    FOR EACH ROW EXECUTE FUNCTION public.guard_child_star_transaction();

-- 銀行的定存（開、領、解約）只在銀行資料表之間搬，沒有星幣紀錄：在共用的檢查裡擋。
-- 打開銀行看餘額（bank_get）改用不檢查密碼的版本，參觀時還是看得到。
CREATE OR REPLACE FUNCTION public.lock_my_family_child_for_read(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM assert_my_family_profile(p_user_id);
    PERFORM 1 FROM profiles WHERE id = p_user_id AND role = 'child' FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'not a child profile' USING ERRCODE = '42501';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.lock_my_family_child(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM lock_my_family_child_for_read(p_user_id);
    PERFORM assert_child_unlocked(p_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.bank_get(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_interest integer;
BEGIN
    PERFORM lock_my_family_child_for_read(p_user_id);
    v_interest := bank_settle(p_user_id);
    RETURN bank_state(p_user_id) || jsonb_build_object('interest_earned', v_interest);
END;
$$;

-- 任務：完成、取消完成
DROP POLICY IF EXISTS "Child unlock: logs (insert)" ON public.daily_logs;
CREATE POLICY "Child unlock: logs (insert)" ON public.daily_logs AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (is_child_unlocked(user_id));
DROP POLICY IF EXISTS "Child unlock: logs (update)" ON public.daily_logs;
CREATE POLICY "Child unlock: logs (update)" ON public.daily_logs AS RESTRICTIVE
    FOR UPDATE TO authenticated USING (is_child_unlocked(user_id)) WITH CHECK (is_child_unlocked(user_id));
DROP POLICY IF EXISTS "Child unlock: logs (delete)" ON public.daily_logs;
CREATE POLICY "Child unlock: logs (delete)" ON public.daily_logs AS RESTRICTIVE
    FOR DELETE TO authenticated USING (is_child_unlocked(user_id));

-- 星幣換零用錢的申請
DROP POLICY IF EXISTS "Child unlock: exchange requests (insert)" ON public.exchange_requests;
CREATE POLICY "Child unlock: exchange requests (insert)" ON public.exchange_requests AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (is_child_unlocked(child_id));
DROP POLICY IF EXISTS "Child unlock: exchange requests (update)" ON public.exchange_requests;
CREATE POLICY "Child unlock: exchange requests (update)" ON public.exchange_requests AS RESTRICTIVE
    FOR UPDATE TO authenticated USING (is_child_unlocked(child_id)) WITH CHECK (is_child_unlocked(child_id));
DROP POLICY IF EXISTS "Child unlock: exchange requests (delete)" ON public.exchange_requests;
CREATE POLICY "Child unlock: exchange requests (delete)" ON public.exchange_requests AS RESTRICTIVE
    FOR DELETE TO authenticated USING (is_child_unlocked(child_id));

-- ------------------------------------------------------------
-- 5. 權限
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.parent_session_unlocked() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_child_unlocked(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_child_star_transaction() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_my_family_child_for_read(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_my_family_child(uuid) FROM PUBLIC, anon, authenticated;
-- RLS policy 會用到，登入者要能呼叫
REVOKE ALL ON FUNCTION public.is_child_unlocked(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_child_unlocked(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.family_child_locks() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.child_unlock_status(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_child_pin(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lock_child_session() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_child_pin(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clear_child_pin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.family_child_locks() TO authenticated;
GRANT EXECUTE ON FUNCTION public.child_unlock_status(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_child_pin(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lock_child_session() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_child_pin(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clear_child_pin(uuid) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
