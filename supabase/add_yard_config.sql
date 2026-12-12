-- ============================================================
-- 院子：每位家庭成員的院子（小木屋的位置、大小、材質）
-- 前端資料定義：src/features/yard/yardModel.ts（YardConfig）
--
-- 權限照 set_room_config：小孩用家長的登入在操作，所以讓「同一個家庭的人」都能存，
-- 不放寬 profiles 整張表的 UPDATE 權限。
-- 孩子設了密碼的話，和房間一樣要解鎖才能改（secure_child_writes.sql 的 guard_child_row）。
--
-- 執行順序：在 add_room_config.sql、secure_child_writes.sql 之後執行。可以重複執行。
-- ============================================================
BEGIN;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS yard_config JSONB;

CREATE OR REPLACE FUNCTION public.set_yard_config(p_profile_id uuid, p_config jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_config IS NOT NULL AND (jsonb_typeof(p_config) <> 'object' OR pg_column_size(p_config) > 8192) THEN
        RAISE EXCEPTION 'invalid yard config' USING ERRCODE = '22023';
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
        RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
    END IF;
    UPDATE profiles SET yard_config = p_config WHERE id = p_profile_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_yard_config(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_yard_config(uuid, jsonb) TO authenticated;

-- 有密碼的孩子：要解鎖或家長模式才能改院子
DROP TRIGGER IF EXISTS guard_child_profile_yard ON public.profiles;
CREATE TRIGGER guard_child_profile_yard
    BEFORE UPDATE OF yard_config ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_child_row('id');

COMMIT;

NOTIFY pgrst, 'reload schema';
