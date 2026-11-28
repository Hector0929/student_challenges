-- 捏臉頭像：每位家庭成員的頭像設定（臉型、髮型、衣服…選了哪幾號）
-- 在 Supabase SQL Editor 整份貼上執行一次即可（可重複執行）
-- 前端部件定義：src/features/avatar/avatarParts.ts

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_config JSONB;

-- profiles 的 UPDATE 只允許改自己的資料；小孩沒有自己的登入帳號（用家長的登入在操作），
-- 所以用這個函式讓「同一個家庭的人」設定頭像，不放寬整張表的權限。
CREATE OR REPLACE FUNCTION set_avatar_config(p_profile_id UUID, p_config JSONB)
RETURNS VOID AS $$
BEGIN
  IF p_config IS NOT NULL AND (jsonb_typeof(p_config) <> 'object' OR pg_column_size(p_config) > 2048) THEN
    RAISE EXCEPTION 'invalid avatar config';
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
  UPDATE profiles SET avatar_config = p_config WHERE id = p_profile_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION set_avatar_config(UUID, JSONB) TO authenticated;
