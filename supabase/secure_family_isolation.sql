-- 家庭之間的資料隔離＋重要的星幣交易改在伺服器上一次完成
-- 在 Supabase SQL Editor 整份貼上執行一次即可（可重複執行）
--
-- 修掉的問題：
--   1. 幾張表的權限是「任何人（連沒登入的人）都可以讀寫」：
--      daily_logs、exchange_requests、quests、tower_events、profiles（新增）
--   2. 任何家長都能改「別人家」的任務指派、幫別人家的孩子加星幣、改系統內建任務
--   3. 6 個用最高權限執行的函式沒有檢查呼叫的人：
--      get_tower_progress、update_tower_progress、reset_tower_progress、
--      award_dice、purchase_dice、get_custom_sentences
--   4. 買怪獸、核准／拒絕兌換原本在網頁上分好幾步做，中途失敗會只做一半
--      → 改成 buy_monster()、approve_exchange_request()、reject_exchange_request()
--
-- 注意：孩子沒有自己的登入，是用家長的登入身分在玩，所以資料庫只能分出「哪個家庭」，
--       分不出「家長還是孩子」。這份 SQL 擋的是「別人家」和「沒登入的人」。

-- 整份包在同一個交易裡：中途任何一步失敗，全部不會生效
BEGIN;

-- ============================================================
-- 0. 共用檢查：這個 profile 是不是登入者自己家的人
-- ============================================================
CREATE OR REPLACE FUNCTION is_my_family_profile(p_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM profiles actor
    JOIN profiles target ON target.id = p_profile_id
    WHERE actor.id = auth.uid()
      AND (actor.id = target.id OR (actor.family_id IS NOT NULL AND actor.family_id = target.family_id))
  );
$$;

CREATE OR REPLACE FUNCTION assert_my_family_profile(p_profile_id UUID)
RETURNS VOID
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_profile_id IS NULL OR NOT is_my_family_profile(p_profile_id) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
END;
$$;

-- ============================================================
-- 1. daily_logs（任務完成紀錄）
-- ============================================================
DROP POLICY IF EXISTS "Anyone can view logs" ON daily_logs;
DROP POLICY IF EXISTS "Anyone can update logs" ON daily_logs;
DROP POLICY IF EXISTS "Anyone can insert logs" ON daily_logs;
DROP POLICY IF EXISTS "Users can insert logs" ON daily_logs;
DROP POLICY IF EXISTS "Users can view logs" ON daily_logs;
DROP POLICY IF EXISTS "Users can update logs" ON daily_logs;
DROP POLICY IF EXISTS "Users can insert own logs" ON daily_logs;
DROP POLICY IF EXISTS "Family members can view logs" ON daily_logs;
DROP POLICY IF EXISTS "Family parents or owner can update logs" ON daily_logs;
DROP POLICY IF EXISTS "Family can view logs" ON daily_logs;
DROP POLICY IF EXISTS "Family can insert logs" ON daily_logs;
DROP POLICY IF EXISTS "Family can update logs" ON daily_logs;

CREATE POLICY "Family can view logs" ON daily_logs
  FOR SELECT TO authenticated USING (is_my_family_profile(user_id));
CREATE POLICY "Family can insert logs" ON daily_logs
  FOR INSERT TO authenticated WITH CHECK (is_my_family_profile(user_id));
CREATE POLICY "Family can update logs" ON daily_logs
  FOR UPDATE TO authenticated USING (is_my_family_profile(user_id)) WITH CHECK (is_my_family_profile(user_id));

-- ============================================================
-- 2. exchange_requests（星幣換零用錢）
--    新增、查看只限自己家；核准／拒絕只能透過下面的函式
-- ============================================================
DROP POLICY IF EXISTS "Anyone can view exchange requests" ON exchange_requests;
DROP POLICY IF EXISTS "Anyone can insert exchange requests" ON exchange_requests;
DROP POLICY IF EXISTS "Anyone can update exchange requests" ON exchange_requests;
DROP POLICY IF EXISTS "Family can view exchange requests" ON exchange_requests;
DROP POLICY IF EXISTS "Family can insert exchange requests" ON exchange_requests;

CREATE POLICY "Family can view exchange requests" ON exchange_requests
  FOR SELECT TO authenticated USING (is_my_family_profile(child_id));
CREATE POLICY "Family can insert exchange requests" ON exchange_requests
  FOR INSERT TO authenticated WITH CHECK (
    is_my_family_profile(child_id)
    AND status = 'pending'
    AND family_id = (SELECT family_id FROM profiles WHERE id = child_id)
  );

-- ============================================================
-- 3. quests（任務）
--    系統內建任務（created_by 是空的）大家都看得到但不能改；家庭任務只限自己家
-- ============================================================
-- 舊資料：如果整個系統只有一個家庭，把沒有建立者的任務歸給那個家庭，家長才改得到
UPDATE quests
SET created_by = (SELECT id FROM profiles WHERE role = 'parent' AND family_id IS NOT NULL ORDER BY created_at LIMIT 1)
WHERE created_by IS NULL
  AND (SELECT count(*) FROM families) = 1;

DROP POLICY IF EXISTS "Quests are viewable by everyone" ON quests;
DROP POLICY IF EXISTS "Parents can manage family quests" ON quests;
DROP POLICY IF EXISTS "View System and Family Quests" ON quests;
DROP POLICY IF EXISTS "Family can manage quests" ON quests;

CREATE POLICY "View System and Family Quests" ON quests
  FOR SELECT TO authenticated USING (created_by IS NULL OR is_my_family_profile(created_by));
CREATE POLICY "Family can manage quests" ON quests
  FOR ALL TO authenticated
  USING (created_by IS NOT NULL AND is_my_family_profile(created_by))
  WITH CHECK (created_by IS NOT NULL AND is_my_family_profile(created_by));

-- ============================================================
-- 4. quest_assignments（任務指派給哪個孩子）
-- ============================================================
DROP POLICY IF EXISTS "Parents manage assignments" ON quest_assignments;
DROP POLICY IF EXISTS "View Family Assignments" ON quest_assignments;
DROP POLICY IF EXISTS "Family can manage assignments" ON quest_assignments;

CREATE POLICY "Family can manage assignments" ON quest_assignments
  FOR ALL TO authenticated
  USING (is_my_family_profile(child_id))
  WITH CHECK (is_my_family_profile(child_id));

-- ============================================================
-- 5. star_transactions（星幣進出）：只能記在自己家的孩子身上
-- ============================================================
DROP POLICY IF EXISTS "Manage Own Transactions" ON star_transactions;
DROP POLICY IF EXISTS "Family can add transactions" ON star_transactions;

CREATE POLICY "Family can add transactions" ON star_transactions
  FOR INSERT TO authenticated WITH CHECK (is_my_family_profile(user_id));

-- ============================================================
-- 6. profiles：只能新增自己，或新增到自己家
-- ============================================================
DROP POLICY IF EXISTS "Users can insert profiles" ON profiles;
DROP POLICY IF EXISTS "Family can add profiles" ON profiles;

CREATE POLICY "Family can add profiles" ON profiles
  FOR INSERT TO authenticated WITH CHECK (
    id = auth.uid()
    OR (family_id IS NOT NULL AND family_id = get_my_family_id())
  );

-- ============================================================
-- 7. tower_events：怪獸塔的關卡設定，不是個人資料；只開給登入的人看
-- ============================================================
DROP POLICY IF EXISTS "Anyone can view tower events" ON tower_events;
DROP POLICY IF EXISTS "Signed-in users can view tower events" ON tower_events;

CREATE POLICY "Signed-in users can view tower events" ON tower_events
  FOR SELECT TO authenticated USING (true);

-- ============================================================
-- 8. 補上身分檢查的函式（內容和原本一樣，只多了第一行的檢查）
-- ============================================================
CREATE OR REPLACE FUNCTION get_tower_progress(p_user_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_progress tower_progress%ROWTYPE;
BEGIN
  PERFORM assert_my_family_profile(p_user_id);

  SELECT * INTO v_progress FROM tower_progress WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    INSERT INTO tower_progress (user_id, dice_count, current_floor, highest_floor, monsters_collected, total_climbs)
    VALUES (p_user_id, 3, 1, 1, '{}', 0)
    RETURNING * INTO v_progress;
  END IF;

  RETURN jsonb_build_object(
    'id', v_progress.id,
    'user_id', v_progress.user_id,
    'current_floor', v_progress.current_floor,
    'dice_count', v_progress.dice_count,
    'monsters_collected', v_progress.monsters_collected,
    'total_climbs', v_progress.total_climbs,
    'highest_floor', v_progress.highest_floor,
    'last_roll_result', v_progress.last_roll_result,
    'last_event_type', v_progress.last_event_type,
    'last_event_floor', v_progress.last_event_floor,
    'created_at', v_progress.created_at,
    'updated_at', v_progress.updated_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION update_tower_progress(
  p_user_id UUID,
  p_current_floor INTEGER DEFAULT NULL,
  p_dice_count INTEGER DEFAULT NULL,
  p_monsters_collected TEXT[] DEFAULT NULL,
  p_total_climbs INTEGER DEFAULT NULL,
  p_highest_floor INTEGER DEFAULT NULL,
  p_last_roll_result INTEGER DEFAULT NULL,
  p_last_event_type TEXT DEFAULT NULL,
  p_last_event_floor INTEGER DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_progress tower_progress%ROWTYPE;
BEGIN
  IF NOT is_my_family_profile(p_user_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'not allowed');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM tower_progress WHERE user_id = p_user_id) THEN
    INSERT INTO tower_progress (user_id, dice_count, current_floor, highest_floor, monsters_collected, total_climbs)
    VALUES (p_user_id, 3, 1, 1, '{}', 0);
  END IF;

  UPDATE tower_progress SET
    current_floor = COALESCE(p_current_floor, current_floor),
    dice_count = COALESCE(p_dice_count, dice_count),
    monsters_collected = COALESCE(p_monsters_collected, monsters_collected),
    total_climbs = COALESCE(p_total_climbs, total_climbs),
    highest_floor = COALESCE(p_highest_floor, highest_floor),
    last_roll_result = COALESCE(p_last_roll_result, last_roll_result),
    last_event_type = COALESCE(p_last_event_type, last_event_type),
    last_event_floor = COALESCE(p_last_event_floor, last_event_floor),
    updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING * INTO v_progress;

  RETURN jsonb_build_object(
    'success', true,
    'current_floor', v_progress.current_floor,
    'dice_count', v_progress.dice_count,
    'highest_floor', v_progress.highest_floor
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION reset_tower_progress(p_user_id UUID)
RETURNS tower_progress AS $$
DECLARE
  result tower_progress;
BEGIN
  PERFORM assert_my_family_profile(p_user_id);

  UPDATE tower_progress
  SET current_floor = 1,
      dice_count = dice_count + 5,
      total_climbs = total_climbs + 1,
      updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING * INTO result;

  IF result IS NULL THEN
    INSERT INTO tower_progress (user_id, current_floor, dice_count, total_climbs)
    VALUES (p_user_id, 1, 5, 1)
    RETURNING * INTO result;
  END IF;

  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION award_dice(p_user_id UUID, p_dice_amount INTEGER DEFAULT 2)
RETURNS JSONB AS $$
DECLARE
  v_new_dice_count INTEGER;
BEGIN
  IF NOT is_my_family_profile(p_user_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'not allowed');
  END IF;

  IF p_dice_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'message', '骰子數量必須大於 0');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM tower_progress WHERE user_id = p_user_id) THEN
    INSERT INTO tower_progress (user_id, dice_count, current_floor, highest_floor, monsters_collected, total_climbs)
    VALUES (p_user_id, 3 + p_dice_amount, 1, 1, '{}', 0)
    RETURNING dice_count INTO v_new_dice_count;
  ELSE
    UPDATE tower_progress
    SET dice_count = dice_count + p_dice_amount
    WHERE user_id = p_user_id
    RETURNING dice_count INTO v_new_dice_count;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'new_dice_count', v_new_dice_count,
    'awarded', p_dice_amount,
    'message', '骰子已添加'
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION purchase_dice(p_user_id UUID, p_dice_amount INTEGER)
RETURNS JSONB AS $$
DECLARE
  v_star_cost INTEGER;
  v_current_stars INTEGER;
  v_new_dice_count INTEGER;
BEGIN
  IF NOT is_my_family_profile(p_user_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'not allowed');
  END IF;

  IF p_dice_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'message', '購買數量必須大於 0');
  END IF;

  -- 5 星幣換 2 顆骰子
  IF p_dice_amount % 2 != 0 THEN
    v_star_cost := CEIL((p_dice_amount::FLOAT / 2.0) * 5);
  ELSE
    v_star_cost := (p_dice_amount / 2) * 5;
  END IF;

  -- 鎖住孩子這一列，連點兩下也不會扣兩次
  PERFORM 1 FROM profiles WHERE id = p_user_id FOR UPDATE;
  v_current_stars := get_child_star_balance(p_user_id);

  IF v_current_stars IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', '找不到使用者資料');
  END IF;

  IF v_current_stars < v_star_cost THEN
    RETURN jsonb_build_object('success', false, 'message', '星幣不足', 'current_balance', v_current_stars, 'required', v_star_cost);
  END IF;

  INSERT INTO star_transactions (user_id, amount, type, description)
  VALUES (p_user_id, -v_star_cost, 'spend', '購買骰子 x' || p_dice_amount);

  IF NOT EXISTS (SELECT 1 FROM tower_progress WHERE user_id = p_user_id) THEN
    INSERT INTO tower_progress (user_id, dice_count, current_floor, highest_floor, monsters_collected, total_climbs)
    VALUES (p_user_id, p_dice_amount + 3, 1, 1, '{}', 0)
    RETURNING dice_count INTO v_new_dice_count;
  ELSE
    UPDATE tower_progress
    SET dice_count = dice_count + p_dice_amount
    WHERE user_id = p_user_id
    RETURNING dice_count INTO v_new_dice_count;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'new_star_balance', v_current_stars - v_star_cost,
    'new_dice_count', v_new_dice_count,
    'spent', v_star_cost,
    'message', '購買成功'
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'message', SQLERRM);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION get_custom_sentences(p_family_id UUID)
RETURNS JSONB AS $$
BEGIN
  IF p_family_id IS NULL OR p_family_id IS DISTINCT FROM get_my_family_id() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'en', en, 'zh', zh)), '[]'::jsonb)
    FROM custom_sentences
    WHERE family_id = p_family_id
      AND is_active = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================
-- 9. 買怪獸：檢查上架與價格、扣星幣、放進收藏，一次完成
-- ============================================================
CREATE OR REPLACE FUNCTION buy_monster(p_profile_id UUID, p_monster_id TEXT)
RETURNS JSONB AS $$
DECLARE
  v_family UUID;
  v_price INTEGER;
  v_enabled BOOLEAN;
  v_balance INTEGER;
BEGIN
  PERFORM assert_my_family_profile(p_profile_id);

  -- 鎖住孩子這一列，連點兩下也不會扣兩次
  SELECT family_id INTO v_family FROM profiles WHERE id = p_profile_id FOR UPDATE;

  SELECT price, is_enabled INTO v_price, v_enabled
  FROM monster_shop_items
  WHERE family_id = v_family AND monster_id = p_monster_id;

  IF v_price IS NULL OR NOT COALESCE(v_enabled, false) THEN
    RAISE EXCEPTION 'not for sale';
  END IF;

  v_balance := get_child_star_balance(p_profile_id);
  IF v_balance < v_price THEN
    RAISE EXCEPTION 'not enough stars';
  END IF;

  INSERT INTO star_transactions (user_id, amount, type, description, game_id)
  VALUES (p_profile_id, -v_price, 'spend', '商店購買怪獸', 'shop:' || p_monster_id);

  INSERT INTO tower_progress (user_id, dice_count, current_floor, highest_floor, monsters_collected, total_climbs)
  VALUES (p_profile_id, 3, 1, 1, ARRAY[p_monster_id], 0)
  ON CONFLICT (user_id) DO UPDATE
    SET monsters_collected = array_append(COALESCE(tower_progress.monsters_collected, '{}'), p_monster_id),
        updated_at = NOW();

  RETURN jsonb_build_object('monster_id', p_monster_id, 'price', v_price, 'balance', v_balance - v_price);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================
-- 10. 兌換零用錢：核准（檢查餘額、扣星幣）與拒絕，一次完成
-- ============================================================
CREATE OR REPLACE FUNCTION approve_exchange_request(p_request_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_req exchange_requests%ROWTYPE;
  v_balance INTEGER;
BEGIN
  SELECT * INTO v_req FROM exchange_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  PERFORM assert_my_family_profile(v_req.child_id);

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'already reviewed';
  END IF;

  PERFORM 1 FROM profiles WHERE id = v_req.child_id FOR UPDATE;
  v_balance := get_child_star_balance(v_req.child_id);
  IF v_balance < v_req.star_amount THEN
    RAISE EXCEPTION 'not enough stars: % < %', v_balance, v_req.star_amount;
  END IF;

  UPDATE exchange_requests
  SET status = 'approved', reviewed_by = auth.uid(), reviewed_at = NOW()
  WHERE id = p_request_id;

  INSERT INTO star_transactions (user_id, amount, type, description, created_by)
  VALUES (v_req.child_id, -v_req.star_amount, 'spend', '兌換零用錢 ' || v_req.twd_amount || ' 元', auth.uid());

  RETURN jsonb_build_object('request_id', p_request_id, 'balance', v_balance - v_req.star_amount);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION reject_exchange_request(p_request_id UUID, p_reason TEXT DEFAULT NULL)
RETURNS VOID AS $$
DECLARE
  v_child UUID;
  v_status TEXT;
BEGIN
  SELECT child_id, status INTO v_child, v_status FROM exchange_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not found';
  END IF;
  PERFORM assert_my_family_profile(v_child);

  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'already reviewed';
  END IF;

  UPDATE exchange_requests
  SET status = 'rejected', reviewed_by = auth.uid(), reviewed_at = NOW(),
      reject_reason = COALESCE(NULLIF(trim(p_reason), ''), '家長拒絕')
  WHERE id = p_request_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================
-- 11. 函式的執行權限：沒登入的人一律不能呼叫
-- ============================================================
DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    -- 這兩個只回答「是不是自己家」，沒登入時回傳空的，權限規則會用到，留給所有人
    CONTINUE WHEN f.proname IN ('get_my_family_id', 'is_my_family_profile');
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    IF f.proname = 'handle_new_user' THEN
      -- 註冊時由觸發器自動執行，不讓任何人直接呼叫
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated', f.sig);
    ELSE
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
    END IF;
  END LOOP;
END $$;

COMMIT;
