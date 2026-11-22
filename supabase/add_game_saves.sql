-- 小遊戲雲端存檔：每位小孩、每個遊戲一份 JSON 存檔（例如怪獸單字闖關）
-- 讓同一個小孩在不同裝置上看到同一份進度。
-- 在 Supabase SQL Editor 整份貼上執行一次即可（可重複執行）

-- ============================================
-- 1. 資料表
-- ============================================
CREATE TABLE IF NOT EXISTS game_saves (
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,                 -- 對應 learningItems 的 id，例如 'word_quest'
  data JSONB NOT NULL DEFAULT '{}'::jsonb, -- 遊戲自己定義的存檔內容
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);

-- ============================================
-- 2. RLS：本人或同家庭的家長可以讀寫
--    （小孩沒有自己的登入帳號，玩遊戲時是用家長的登入身分寫入）
-- ============================================
ALTER TABLE game_saves ENABLE ROW LEVEL SECURITY;

-- 與 fix_rls_recursion.sql 相同的輔助函式（已存在時只是覆蓋成同樣內容）
CREATE OR REPLACE FUNCTION get_my_family_id()
RETURNS UUID AS $$
  SELECT family_id FROM profiles WHERE id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

DROP POLICY IF EXISTS "Family can view game saves" ON game_saves;
CREATE POLICY "Family can view game saves" ON game_saves
  FOR SELECT USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM profiles target
      WHERE target.id = game_saves.user_id
        AND target.family_id IS NOT NULL
        AND target.family_id = get_my_family_id()
    )
  );

DROP POLICY IF EXISTS "Owner or family parent can write game saves" ON game_saves;
CREATE POLICY "Owner or family parent can write game saves" ON game_saves
  FOR ALL USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1
      FROM profiles actor
      JOIN profiles target ON target.id = game_saves.user_id
      WHERE actor.id = auth.uid()
        AND actor.role = 'parent'
        AND actor.family_id IS NOT NULL
        AND actor.family_id = target.family_id
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1
      FROM profiles actor
      JOIN profiles target ON target.id = game_saves.user_id
      WHERE actor.id = auth.uid()
        AND actor.role = 'parent'
        AND actor.family_id IS NOT NULL
        AND actor.family_id = target.family_id
    )
  );

-- 驗證：SELECT user_id, game_id, updated_at FROM game_saves LIMIT 5;
