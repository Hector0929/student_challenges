-- ============================================================
-- 星幣只能由伺服器發：孩子的畫面不能再直接寫入星幣紀錄或銀行餘額
--
-- 1. star_transactions：網頁直接新增只剩「家長模式已解鎖」可以（手動調整）；
--    其他一律透過下面的函式，由伺服器檢查金額。
-- 2. earn_stars()：遊戲、練習、怪獸塔的獎勵。每次最多 100 星，
--    每個孩子每天從遊戲得到的星幣有上限（family_settings.daily_star_earn_cap，預設 300，NULL＝不限制）。
--    遊戲是在孩子的裝置上跑的，伺服器沒辦法知道分數是不是真的；上限讓作弊最多只能拿到當天的額度。
-- 3. spend_stars()：玩遊戲付費，餘額檢查和扣款一次完成，5 秒內同一個遊戲不重複扣。
-- 4. 星幣銀行：餘額、利息、定存全部在伺服器上計算（bank_* 函式），網頁不能直接改銀行資料表。
--
-- 執行順序：先跑這個檔，再部署新版網站。整個檔案在一個交易裡。
-- ============================================================
BEGIN;

-- ------------------------------------------------------------
-- 0. 家長可以調整的每日上限
-- ------------------------------------------------------------
ALTER TABLE public.family_settings
    ADD COLUMN IF NOT EXISTS daily_star_earn_cap integer DEFAULT 300 CHECK (daily_star_earn_cap IS NULL OR daily_star_earn_cap >= 0);

-- ------------------------------------------------------------
-- 1. 網頁不能直接寫星幣紀錄和銀行資料
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Parent unlock: star adjustments" ON public.star_transactions;
DROP POLICY IF EXISTS "Parent unlock: star inserts" ON public.star_transactions;
CREATE POLICY "Parent unlock: star inserts" ON public.star_transactions AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (is_parent_unlocked());

DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['world_bank_accounts', 'world_time_deposits']
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Server only: insert" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Server only: insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (false)', t);
        EXECUTE format('DROP POLICY IF EXISTS "Server only: update" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Server only: update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (false) WITH CHECK (false)', t);
        EXECUTE format('DROP POLICY IF EXISTS "Server only: delete" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Server only: delete" ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (false)', t);
    END LOOP;
END;
$$;

-- ------------------------------------------------------------
-- 2. 共用檢查
-- ------------------------------------------------------------

-- 必須是自己家的孩子；鎖住這個孩子，同時進來的星幣操作會排隊，不會重複扣款或超過上限
CREATE OR REPLACE FUNCTION public.lock_my_family_child(p_user_id uuid)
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

-- 今天（台灣時間）還能從遊戲得到多少星幣；NULL 表示不限制
CREATE OR REPLACE FUNCTION public.star_earn_left_today(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_has_row boolean;
    v_cap integer;
    v_earned integer;
    v_day_start timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Taipei')) AT TIME ZONE 'Asia/Taipei';
BEGIN
    SELECT true, fs.daily_star_earn_cap INTO v_has_row, v_cap
    FROM profiles p JOIN family_settings fs ON fs.family_id = p.family_id
    WHERE p.id = p_user_id;
    IF v_has_row IS NULL THEN
        v_cap := 300;
    ELSIF v_cap IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT coalesce(sum(amount), 0) INTO v_earned
    FROM star_transactions
    WHERE user_id = p_user_id
      AND type = 'earn'
      AND game_id IS NOT NULL
      AND game_id <> 'star-bank'
      AND created_at >= v_day_start;

    RETURN greatest(0, v_cap - v_earned);
END;
$$;

-- ------------------------------------------------------------
-- 3. 遊戲獎勵與付費
-- ------------------------------------------------------------

-- 回傳 { awarded: 實際發出的星幣, requested, left_today }；到上限時 awarded 會少於 requested（可能是 0）
CREATE OR REPLACE FUNCTION public.earn_stars(p_user_id uuid, p_amount integer, p_game_id text, p_description text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_left integer;
    v_award integer;
BEGIN
    IF p_amount IS NULL OR p_amount < 1 OR p_amount > 100 THEN
        RAISE EXCEPTION 'invalid amount' USING ERRCODE = '22023';
    END IF;
    IF p_game_id IS NULL OR trim(p_game_id) = '' OR length(p_game_id) > 64 OR p_game_id = 'star-bank' THEN
        RAISE EXCEPTION 'invalid game id' USING ERRCODE = '22023';
    END IF;

    PERFORM lock_my_family_child(p_user_id);

    v_left := star_earn_left_today(p_user_id);
    v_award := CASE WHEN v_left IS NULL THEN p_amount ELSE least(p_amount, v_left) END;

    IF v_award > 0 THEN
        INSERT INTO star_transactions (user_id, amount, type, description, game_id)
        VALUES (p_user_id, v_award, 'earn', left(coalesce(nullif(trim(p_description), ''), '遊戲獎勵'), 200), p_game_id);
    END IF;

    RETURN jsonb_build_object(
        'awarded', v_award,
        'requested', p_amount,
        'left_today', CASE WHEN v_left IS NULL THEN NULL ELSE v_left - v_award END
    );
END;
$$;

-- 回傳 { spent, balance }；星幣不夠丟 'not enough stars: 餘額 < 需要'，5 秒內重複付同一個遊戲丟 'duplicate spend'
CREATE OR REPLACE FUNCTION public.spend_stars(p_user_id uuid, p_amount integer, p_game_id text, p_description text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_balance integer;
BEGIN
    IF p_amount IS NULL OR p_amount < 1 OR p_amount > 100000 THEN
        RAISE EXCEPTION 'invalid amount' USING ERRCODE = '22023';
    END IF;
    IF p_game_id IS NULL OR trim(p_game_id) = '' OR length(p_game_id) > 64 OR p_game_id = 'star-bank' THEN
        RAISE EXCEPTION 'invalid game id' USING ERRCODE = '22023';
    END IF;

    PERFORM lock_my_family_child(p_user_id);

    IF EXISTS (
        SELECT 1 FROM star_transactions
        WHERE user_id = p_user_id AND game_id = p_game_id AND type = 'spend'
          AND created_at > now() - interval '5 seconds'
    ) THEN
        RAISE EXCEPTION 'duplicate spend' USING ERRCODE = '22023';
    END IF;

    v_balance := get_child_star_balance(p_user_id);
    IF v_balance < p_amount THEN
        RAISE EXCEPTION 'not enough stars: % < %', v_balance, p_amount USING ERRCODE = '22023';
    END IF;

    INSERT INTO star_transactions (user_id, amount, type, description, game_id)
    VALUES (p_user_id, -p_amount, 'spend', left(coalesce(nullif(trim(p_description), ''), '花費星幣'), 200), p_game_id);

    RETURN jsonb_build_object('spent', p_amount, 'balance', v_balance - p_amount);
END;
$$;

-- ------------------------------------------------------------
-- 4. 星幣銀行
-- ------------------------------------------------------------

-- 這個孩子家裡的銀行利率（家長沒設定就用預設值，和網頁上顯示的預設一樣）
CREATE OR REPLACE FUNCTION public.bank_rates_for(p_user_id uuid,
    OUT demand_rate numeric, OUT time_rate numeric, OUT min_days integer, OUT penalty_rate numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT coalesce(b.demand_daily_rate, 0.002),
           coalesce(b.time_deposit_daily_rate, 0.01),
           greatest(1, coalesce(b.min_time_deposit_days, 7)),
           least(1, greatest(0, coalesce(b.early_withdraw_penalty_rate, 0.05)))
    FROM profiles p
    LEFT JOIN family_bank_settings b ON b.family_id = p.family_id
    WHERE p.id = p_user_id;
$$;

-- 活存結算利息：只算滿整天的部分，沒滿一天的時間保留到下次
CREATE OR REPLACE FUNCTION public.bank_settle(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_acc world_bank_accounts%ROWTYPE;
    v_days integer;
    v_interest integer;
BEGIN
    INSERT INTO world_bank_accounts (user_id, balance, last_interest_at, simulated_now_at)
    VALUES (p_user_id, 0, now(), now())
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_acc FROM world_bank_accounts WHERE user_id = p_user_id FOR UPDATE;
    v_days := greatest(0, floor(extract(epoch FROM (now() - v_acc.last_interest_at)) / 86400))::integer;
    IF v_days = 0 THEN
        RETURN 0;
    END IF;

    v_interest := greatest(0, floor(v_acc.balance * (SELECT demand_rate FROM bank_rates_for(p_user_id)) * v_days))::integer;
    UPDATE world_bank_accounts
    SET balance = balance + v_interest,
        last_interest_at = last_interest_at + make_interval(days => v_days),
        simulated_now_at = now(),
        updated_at = now()
    WHERE user_id = p_user_id;
    RETURN v_interest;
END;
$$;

CREATE OR REPLACE FUNCTION public.bank_state(p_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT jsonb_build_object(
        'now', now(),
        'balance', coalesce(a.balance, 0),
        'last_interest_at', coalesce(a.last_interest_at, now()),
        'time_deposits', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'id', d.id, 'principal', d.principal, 'daily_rate', d.daily_rate,
                'start_at', d.start_at, 'matures_at', d.matures_at, 'term_days', d.term_days,
                'status', CASE WHEN now() >= d.matures_at THEN 'matured' ELSE 'active' END
            ) ORDER BY d.created_at)
            FROM world_time_deposits d
            WHERE d.user_id = p_user_id AND d.status IN ('active', 'matured')
        ), '[]'::jsonb)
    )
    FROM (SELECT 1) one
    LEFT JOIN world_bank_accounts a ON a.user_id = p_user_id;
$$;

-- 打開銀行：結算利息並回傳目前狀態（interest_earned 是這次結算到的利息）
CREATE OR REPLACE FUNCTION public.bank_get(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_interest integer;
BEGIN
    PERFORM lock_my_family_child(p_user_id);
    v_interest := bank_settle(p_user_id);
    RETURN bank_state(p_user_id) || jsonb_build_object('interest_earned', v_interest);
END;
$$;

CREATE OR REPLACE FUNCTION public.bank_deposit(p_user_id uuid, p_amount integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_balance integer;
BEGIN
    IF p_amount IS NULL OR p_amount < 1 THEN
        RAISE EXCEPTION 'invalid amount' USING ERRCODE = '22023';
    END IF;
    PERFORM lock_my_family_child(p_user_id);
    PERFORM bank_settle(p_user_id);

    v_balance := get_child_star_balance(p_user_id);
    IF v_balance < p_amount THEN
        RAISE EXCEPTION 'not enough stars: % < %', v_balance, p_amount USING ERRCODE = '22023';
    END IF;

    INSERT INTO star_transactions (user_id, amount, type, description, game_id)
    VALUES (p_user_id, -p_amount, 'spend', '銀行活存存入', 'star-bank');
    UPDATE world_bank_accounts SET balance = balance + p_amount, updated_at = now() WHERE user_id = p_user_id;

    RETURN bank_state(p_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.bank_withdraw(p_user_id uuid, p_amount integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_bank integer;
BEGIN
    IF p_amount IS NULL OR p_amount < 1 THEN
        RAISE EXCEPTION 'invalid amount' USING ERRCODE = '22023';
    END IF;
    PERFORM lock_my_family_child(p_user_id);
    PERFORM bank_settle(p_user_id);

    SELECT balance INTO v_bank FROM world_bank_accounts WHERE user_id = p_user_id;
    IF v_bank < p_amount THEN
        RAISE EXCEPTION 'not enough in bank: % < %', v_bank, p_amount USING ERRCODE = '22023';
    END IF;

    UPDATE world_bank_accounts SET balance = balance - p_amount, updated_at = now() WHERE user_id = p_user_id;
    INSERT INTO star_transactions (user_id, amount, type, description, game_id)
    VALUES (p_user_id, p_amount, 'earn', '銀行活存提領', 'star-bank');

    RETURN bank_state(p_user_id);
END;
$$;

-- 定存：期限和利率用家長設定的「最短定存天數」「定存日利率」
CREATE OR REPLACE FUNCTION public.bank_open_time_deposit(p_user_id uuid, p_amount integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_balance integer;
    v_rates record;
BEGIN
    IF p_amount IS NULL OR p_amount < 1 THEN
        RAISE EXCEPTION 'invalid amount' USING ERRCODE = '22023';
    END IF;
    PERFORM lock_my_family_child(p_user_id);
    PERFORM bank_settle(p_user_id);

    v_balance := get_child_star_balance(p_user_id);
    IF v_balance < p_amount THEN
        RAISE EXCEPTION 'not enough stars: % < %', v_balance, p_amount USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_rates FROM bank_rates_for(p_user_id);
    INSERT INTO star_transactions (user_id, amount, type, description, game_id)
    VALUES (p_user_id, -p_amount, 'spend', '銀行建立定存 ' || p_amount || '⭐', 'star-bank');
    INSERT INTO world_time_deposits (user_id, principal, daily_rate, start_at, matures_at, term_days, status)
    VALUES (p_user_id, p_amount, v_rates.time_rate, now(), now() + make_interval(days => v_rates.min_days), v_rates.min_days, 'active');

    RETURN bank_state(p_user_id);
END;
$$;

-- 到期領取：本金＋利息；回傳狀態加上 payout
CREATE OR REPLACE FUNCTION public.bank_claim_time_deposit(p_user_id uuid, p_deposit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_dep world_time_deposits%ROWTYPE;
    v_payout integer;
BEGIN
    PERFORM lock_my_family_child(p_user_id);
    SELECT * INTO v_dep FROM world_time_deposits
    WHERE id = p_deposit_id AND user_id = p_user_id AND status IN ('active', 'matured') FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'deposit not found' USING ERRCODE = '22023';
    END IF;
    IF now() < v_dep.matures_at THEN
        RAISE EXCEPTION 'deposit not matured' USING ERRCODE = '22023';
    END IF;

    v_payout := v_dep.principal + greatest(0, floor(v_dep.principal * v_dep.daily_rate * v_dep.term_days))::integer;
    DELETE FROM world_time_deposits WHERE id = v_dep.id;
    INSERT INTO star_transactions (user_id, amount, type, description, game_id)
    VALUES (p_user_id, v_payout, 'earn', '銀行定存到期領取', 'star-bank');

    RETURN bank_state(p_user_id) || jsonb_build_object('payout', v_payout);
END;
$$;

-- 提前解約：本金扣掉違約金，沒有利息；回傳狀態加上 payout
CREATE OR REPLACE FUNCTION public.bank_cancel_time_deposit(p_user_id uuid, p_deposit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_dep world_time_deposits%ROWTYPE;
    v_payout integer;
BEGIN
    PERFORM lock_my_family_child(p_user_id);
    SELECT * INTO v_dep FROM world_time_deposits
    WHERE id = p_deposit_id AND user_id = p_user_id AND status IN ('active', 'matured') FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'deposit not found' USING ERRCODE = '22023';
    END IF;
    IF now() >= v_dep.matures_at THEN
        RAISE EXCEPTION 'deposit already matured' USING ERRCODE = '22023';
    END IF;

    v_payout := greatest(0, v_dep.principal - floor(v_dep.principal * (SELECT penalty_rate FROM bank_rates_for(p_user_id))))::integer;
    DELETE FROM world_time_deposits WHERE id = v_dep.id;
    IF v_payout > 0 THEN
        INSERT INTO star_transactions (user_id, amount, type, description, game_id)
        VALUES (p_user_id, v_payout, 'earn', '銀行定存提前解約', 'star-bank');
    END IF;

    RETURN bank_state(p_user_id) || jsonb_build_object('payout', v_payout);
END;
$$;

-- ------------------------------------------------------------
-- 5. 權限：內部用的函式網頁不能直接呼叫；其他只給登入的家庭
-- ------------------------------------------------------------
REVOKE ALL ON FUNCTION public.lock_my_family_child(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bank_rates_for(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bank_settle(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bank_state(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.star_earn_left_today(uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.earn_stars(uuid, integer, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.spend_stars(uuid, integer, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.bank_get(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.bank_deposit(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.bank_withdraw(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.bank_open_time_deposit(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.bank_claim_time_deposit(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.bank_cancel_time_deposit(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.earn_stars(uuid, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.spend_stars(uuid, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bank_get(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bank_deposit(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bank_withdraw(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bank_open_time_deposit(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bank_claim_time_deposit(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bank_cancel_time_deposit(uuid, uuid) TO authenticated;

COMMIT;
