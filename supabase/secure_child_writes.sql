-- ============================================================
-- 孩子的密碼保護（第二步）：其他會改到孩子東西的地方也要解鎖
--
-- add_child_pins.sql 已經擋住星幣、交任務、兌換。這裡補上：
--   學習熟悉度（concept_progress）、單字進度（word_progress）、遊戲存檔（game_saves）、
--   怪獸塔進度（tower_progress）、每日遊戲時間（game_time_daily）、
--   捏臉／房間擺設／裝扮收藏（profiles 的 avatar_config、room_config、owned_cosmetics）、
--   許願任務的指派（quest_assignments）。
-- 規則一樣：有密碼的孩子，要「這台裝置解鎖的是他」或「這台裝置在家長模式」才能改；看不受影響。
--
-- 執行順序：先跑 add_child_pins.sql，再跑這個檔，再部署新版網站。
-- 整個檔案在一個交易裡，可以重複執行。
-- ============================================================
BEGIN;

-- ------------------------------------------------------------
-- 1. 網頁直接讀寫的資料表：用 RLS 擋（刪除孩子時的連帶刪除不受 RLS 影響）
-- ------------------------------------------------------------
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['concept_progress', 'word_progress', 'game_saves']
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Child unlock: insert" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Child unlock: insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (is_child_unlocked(user_id))', t);
        EXECUTE format('DROP POLICY IF EXISTS "Child unlock: update" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Child unlock: update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (is_child_unlocked(user_id)) WITH CHECK (is_child_unlocked(user_id))', t);
        EXECUTE format('DROP POLICY IF EXISTS "Child unlock: delete" ON public.%I', t);
        EXECUTE format('CREATE POLICY "Child unlock: delete" ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (is_child_unlocked(user_id))', t);
    END LOOP;
END;
$$;

-- 許願：孩子許願時會把任務指派給自己；家長指派任務照常（家長模式已解鎖）
DROP POLICY IF EXISTS "Child unlock: assignments (insert)" ON public.quest_assignments;
CREATE POLICY "Child unlock: assignments (insert)" ON public.quest_assignments AS RESTRICTIVE
    FOR INSERT TO authenticated WITH CHECK (is_child_unlocked(child_id));

-- ------------------------------------------------------------
-- 2. 只能透過伺服器函式改的資料：用觸發器擋（函式是 SECURITY DEFINER 也一樣會觸發）
-- ------------------------------------------------------------

-- 通用：檢查這一列屬於的孩子（欄位名稱由觸發器的參數指定）
CREATE OR REPLACE FUNCTION public.guard_child_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM assert_child_unlocked((to_jsonb(NEW) ->> TG_ARGV[0])::uuid);
    RETURN NEW;
END;
$$;

-- 怪獸塔：只擋「更新」。第一次打開（參觀也一樣）會建立一列預設進度，那不算改東西。
-- 買骰子、買怪獸會先扣星幣，已經在星幣那裡擋住了。
DROP TRIGGER IF EXISTS guard_child_tower_progress ON public.tower_progress;
CREATE TRIGGER guard_child_tower_progress
    BEFORE UPDATE ON public.tower_progress
    FOR EACH ROW EXECUTE FUNCTION public.guard_child_row('user_id');

-- 每日遊戲時間（add_game_time）
DROP TRIGGER IF EXISTS guard_child_game_time ON public.game_time_daily;
CREATE TRIGGER guard_child_game_time
    BEFORE INSERT OR UPDATE ON public.game_time_daily
    FOR EACH ROW EXECUTE FUNCTION public.guard_child_row('user_id');

-- 捏臉、房間擺設、裝扮收藏（set_avatar_config、set_room_config、buy_cosmetics）
DROP TRIGGER IF EXISTS guard_child_profile_look ON public.profiles;
CREATE TRIGGER guard_child_profile_look
    BEFORE UPDATE OF avatar_config, room_config, owned_cosmetics ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_child_row('id');

REVOKE ALL ON FUNCTION public.guard_child_row() FROM PUBLIC, anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
