-- 裝扮小舖：用星幣買頭像部件、房間家具、房間擴建、小木屋的牆面屋頂和院子擴建
-- 在 Supabase SQL Editor 整份貼上執行一次即可（可重複執行）
-- 前端商品清單：src/features/cosmetics/cosmetics.ts（價格必須和下面 buy_cosmetics 的表一致）

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS owned_cosmetics TEXT[] NOT NULL DEFAULT '{}';

-- 家長設定（家長設定頁 → 裝扮小舖）：關掉商店、每週最多花多少星幣（NULL＝不限制）
ALTER TABLE family_settings ADD COLUMN IF NOT EXISTS cosmetics_shop_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE family_settings ADD COLUMN IF NOT EXISTS cosmetics_weekly_limit INTEGER
  CHECK (cosmetics_weekly_limit IS NULL OR cosmetics_weekly_limit > 0);

-- 一次買一件或多件（捏臉時可能同時試穿好幾件）。
-- 全部在同一個交易裡：檢查權限 → 鎖住這個人的資料 → 算價格 → 檢查星幣 → 扣款 → 加進收藏。
-- 價格只看這裡的表，不相信前端傳來的數字。
CREATE OR REPLACE FUNCTION buy_cosmetics(p_profile_id UUID, p_item_ids TEXT[])
RETURNS JSONB AS $$
DECLARE
  v_owned TEXT[];
  v_new TEXT[];
  v_unknown TEXT;
  v_total INTEGER;
  v_names TEXT;
  v_balance INTEGER;
  v_open BOOLEAN;
  v_limit INTEGER;
  v_week_spent INTEGER;
  v_off_season TEXT;
  v_month INTEGER := extract(month FROM now() AT TIME ZONE 'Asia/Taipei')::INT;
BEGIN
  IF p_item_ids IS NULL OR cardinality(p_item_ids) = 0 OR cardinality(p_item_ids) > 20 THEN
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
  SELECT COALESCE(owned_cosmetics, '{}') INTO v_owned FROM profiles WHERE id = p_profile_id FOR UPDATE;

  -- months：季節限定商品只在這些月份（台灣時間）賣；NULL＝一直都有賣（和前端 SEASONS 一致）
  WITH catalog(id, name, price, months) AS (
    VALUES
      ('eyes:cool', '酷酷眼', 30, NULL::INT[]),
      ('faceAcc:shades', '墨鏡', 30, NULL),
      ('hat:horn', '小惡魔角', 40, NULL),
      ('hair:twin', '雙馬尾', 40, NULL),
      ('hat:crown', '皇冠', 60, NULL),
      ('outfit:cape', '魔法師斗篷', 60, NULL),
      ('furniture:trophy', '獎盃', 30, NULL),
      ('furniture:aquarium', '魚缸', 50, NULL),
      ('furniture:piano', '鋼琴', 70, NULL),
      ('furniture:tent', '小帳篷', 80, NULL),
      ('room:size8', '房間擴建 8×8', 500, NULL),
      ('room:size9', '房間擴建 9×9', 1000, NULL),
      ('cabinRoof:redtile', '小木屋紅瓦屋頂', 50, NULL),
      ('cabinWall:white', '小木屋白漆牆', 60, NULL),
      ('cabinRoof:moss', '小木屋青苔屋頂', 70, NULL),
      ('cabinWall:stone', '小木屋石頭牆', 90, NULL),
      ('yard:size28', '院子擴建 28×28', 600, NULL),
      ('yard:size32', '院子擴建 32×32', 1200, NULL),
      ('hat:tigerhat', '虎頭帽', 50, ARRAY[1, 2]),
      ('furniture:lantern', '紅燈籠', 40, ARRAY[1, 2]),
      ('hat:bunny', '玉兔耳朵', 40, ARRAY[9]),
      ('furniture:moonlamp', '月亮燈', 60, ARRAY[9]),
      ('hat:witch', '巫師帽', 50, ARRAY[10]),
      ('furniture:pumpkin', '南瓜燈', 40, ARRAY[10]),
      ('hat:santa', '聖誕帽', 50, ARRAY[12]),
      ('furniture:xmastree', '聖誕樹', 80, ARRAY[12])
  ),
  wanted AS (
    SELECT DISTINCT unnest(p_item_ids) AS id
  )
  SELECT
    (SELECT w.id FROM wanted w LEFT JOIN catalog c ON c.id = w.id WHERE c.id IS NULL LIMIT 1),
    COALESCE(array_agg(c.id ORDER BY c.id) FILTER (WHERE NOT c.id = ANY(v_owned)), '{}'),
    COALESCE(SUM(c.price) FILTER (WHERE NOT c.id = ANY(v_owned)), 0),
    string_agg(c.name, '、' ORDER BY c.id) FILTER (WHERE NOT c.id = ANY(v_owned)),
    (array_agg(c.id ORDER BY c.id) FILTER (WHERE NOT c.id = ANY(v_owned) AND c.months IS NOT NULL AND NOT v_month = ANY(c.months)))[1]
  INTO v_unknown, v_new, v_total, v_names, v_off_season
  FROM wanted w
  JOIN catalog c ON c.id = w.id;

  IF v_unknown IS NOT NULL THEN
    RAISE EXCEPTION 'unknown item: %', v_unknown;
  END IF;

  -- 季節限定商品過了檔期就不賣（已經買過的不受影響）
  IF v_off_season IS NOT NULL THEN
    RAISE EXCEPTION 'out of season: %', v_off_season;
  END IF;

  -- 房間擴建要照順序：9×9 要先有（或同時買）8×8
  IF 'room:size9' = ANY(v_new) AND NOT ('room:size8' = ANY(v_owned) OR 'room:size8' = ANY(v_new)) THEN
    RAISE EXCEPTION 'room size8 first';
  END IF;

  -- 院子擴建也要照順序：32×32 要先有（或同時買）28×28
  IF 'yard:size32' = ANY(v_new) AND NOT ('yard:size28' = ANY(v_owned) OR 'yard:size28' = ANY(v_new)) THEN
    RAISE EXCEPTION 'yard size28 first';
  END IF;

  -- 全部都已經買過了：不扣錢，直接回傳
  IF cardinality(v_new) = 0 THEN
    RETURN jsonb_build_object('owned', to_jsonb(v_owned), 'spent', 0, 'balance', get_child_star_balance(p_profile_id));
  END IF;

  -- 家長的規則（沒有設定過＝開放、不限制）
  SELECT COALESCE(fs.cosmetics_shop_enabled, true), fs.cosmetics_weekly_limit
  INTO v_open, v_limit
  FROM profiles p
  LEFT JOIN family_settings fs ON fs.family_id = p.family_id
  WHERE p.id = p_profile_id;

  IF NOT v_open THEN
    RAISE EXCEPTION 'shop closed';
  END IF;

  IF v_limit IS NOT NULL THEN
    -- 這週＝台灣時間星期一 00:00 起（前端 weekStartTaipei 用一樣的算法）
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
  VALUES (p_profile_id, -v_total, 'spend', '裝扮小舖: ' || v_names, 'cosmetics:' || array_to_string(v_new, ','), auth.uid());

  UPDATE profiles SET owned_cosmetics = v_owned || v_new WHERE id = p_profile_id
  RETURNING owned_cosmetics INTO v_owned;

  RETURN jsonb_build_object('owned', to_jsonb(v_owned), 'spent', v_total, 'balance', v_balance - v_total);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION buy_cosmetics(UUID, TEXT[]) TO authenticated;
