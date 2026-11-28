-- 我的房間：每位家庭成員的房間佈置（牆壁、地板、家具和怪獸擺在哪一格）
-- 在 Supabase SQL Editor 整份貼上執行一次即可（可重複執行）
-- 前端資料定義：src/features/room/roomModel.ts

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS room_config JSONB;

-- 和 set_avatar_config 一樣：小孩用家長的登入在操作，所以讓「同一個家庭的人」都能存，
-- 不放寬 profiles 整張表的 UPDATE 權限。
CREATE OR REPLACE FUNCTION set_room_config(p_profile_id UUID, p_config JSONB)
RETURNS VOID AS $$
BEGIN
  IF p_config IS NOT NULL AND (jsonb_typeof(p_config) <> 'object' OR pg_column_size(p_config) > 8192) THEN
    RAISE EXCEPTION 'invalid room config';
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
  UPDATE profiles SET room_config = p_config WHERE id = p_profile_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION set_room_config(UUID, JSONB) TO authenticated;
