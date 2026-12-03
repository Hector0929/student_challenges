-- 每天的遊戲時間上限：獎勵遊戲＋怪獸塔加起來每天最多玩幾分鐘（學習類的遊戲不算）
-- 在 Supabase SQL Editor 整份貼上執行一次即可（可重複執行）
-- 前端：src/hooks/useDailyGameTime.ts、家長設定頁「遊戲與學習管理」

-- 1. 家長設定：每天最多幾分鐘（NULL＝不限制）
ALTER TABLE family_settings ADD COLUMN IF NOT EXISTS daily_game_minutes INTEGER
  CHECK (daily_game_minutes IS NULL OR (daily_game_minutes > 0 AND daily_game_minutes <= 600));

-- 2. 每個孩子每天（台灣日期）已經玩了幾秒
CREATE TABLE IF NOT EXISTS game_time_daily (
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  seconds INTEGER NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day)
);

ALTER TABLE game_time_daily ENABLE ROW LEVEL SECURITY;

-- 同一個家庭看得到（孩子沒有自己的登入，是用家長的登入身分在玩）
DROP POLICY IF EXISTS "Family can view game time" ON game_time_daily;
CREATE POLICY "Family can view game time" ON game_time_daily
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM profiles actor
      JOIN profiles target ON target.id = game_time_daily.user_id
      WHERE actor.id = auth.uid()
        AND (actor.id = target.id OR (actor.family_id IS NOT NULL AND actor.family_id = target.family_id))
    )
  );
-- 不開放直接寫入：只能透過下面的 add_game_time()

-- 3. 加上剛剛玩的秒數，回傳今天的總秒數
CREATE OR REPLACE FUNCTION add_game_time(p_profile_id UUID, p_seconds INTEGER)
RETURNS INTEGER AS $$
DECLARE
  v_day DATE := (now() AT TIME ZONE 'Asia/Taipei')::DATE;
  v_total INTEGER;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM profiles actor
    JOIN profiles target ON target.id = p_profile_id
    WHERE actor.id = auth.uid()
      AND (actor.id = target.id OR (actor.family_id IS NOT NULL AND actor.family_id = target.family_id))
  ) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  -- 前端每 15 秒左右送一次；一次最多算 2 分鐘，避免奇怪的數字
  INSERT INTO game_time_daily (user_id, day, seconds)
  VALUES (p_profile_id, v_day, LEAST(GREATEST(COALESCE(p_seconds, 0), 0), 120))
  ON CONFLICT (user_id, day) DO UPDATE
    SET seconds = game_time_daily.seconds + EXCLUDED.seconds, updated_at = NOW()
  RETURNING seconds INTO v_total;

  RETURN v_total;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION add_game_time(UUID, INTEGER) TO authenticated;
