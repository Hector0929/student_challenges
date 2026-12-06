import React, { lazy, Suspense, useState } from 'react';
import { Plus, Trash2, X, Save, Users } from 'lucide-react';
import { ClayDialog } from '../components/ClayDialog';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';
import { useUser } from '../contexts/UserContext';
import { ProfileAvatar } from '../features/avatar/ProfileAvatar';
import { AvatarEditor } from '../features/avatar/AvatarEditor';
import { ChildPinSetting } from '../features/childLock/ChildPinSetting';
import { fetchFamilyChildLocks } from '../lib/childPin';

const RoomFullScreen = lazy(() => import('../features/room/RoomFullScreen').then((m) => ({ default: m.RoomFullScreen })));

export const ChildManagement: React.FC = () => {
    const { user } = useUser();
    const queryClient = useQueryClient();
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [avatarChild, setAvatarChild] = useState<Profile | null>(null);
    const [roomChildId, setRoomChildId] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        avatar_url: '👦'
    });

    const commonEmojis = ['👦', '👧', '🧒', '👶', '🦸', '🦹', '🧙', '🧚', '🐱', '🐶', '🦁', '🐻', '🐼', '🦊'];

    // Fetch all children
    const { data: children, isLoading } = useQuery({
        queryKey: ['children'],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('role', 'child')
                .order('name');

            if (error) throw error;
            return data as Profile[];
        },
    });

    // 孩子的密碼保護（伺服器還沒更新時當作都沒設定）
    const { data: childLocks } = useQuery({
        queryKey: ['child_locks'],
        queryFn: () => fetchFamilyChildLocks().catch(() => ({ locks: [], unlocked_child: null })),
    });

    // Create child mutation
    const createChildMutation = useMutation({
        mutationFn: async (childData: { name: string; avatar_url: string }) => {
            if (!user?.family_id) throw new Error('無法取得家庭資訊');

            const { data, error } = await supabase
                .from('profiles')
                .insert({
                    role: 'child',
                    name: childData.name,
                    avatar_url: childData.avatar_url,
                    family_id: user.family_id // Link to current family
                })
                .select()
                .single();

            if (error) throw error;
            return data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['children'] });
            setIsDialogOpen(false);
            setFormData({ name: '', avatar_url: '👦' });
        },
    });

    // Delete child mutation
    const deleteChildMutation = useMutation({
        mutationFn: async (childId: string) => {
            // 伺服器函式：限家長模式、限自己家的孩子，孩子的紀錄會一起刪掉
            const { error } = await supabase.rpc('delete_family_child', { p_child_id: childId });
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['children'] });
            queryClient.invalidateQueries({ queryKey: ['child_locks'] });
            alert('刪除成功！');
        },
        onError: (error) => {
            console.error('刪除失敗:', error);
            const msg = error instanceof Error ? error.message : String(error);
            alert(
                /delete_family_child|schema cache/.test(msg)
                    ? '刪除失敗：請先在 Supabase SQL Editor 執行 supabase/add_delete_child.sql。'
                    : /parent pin required/.test(msg)
                      ? '刪除失敗：請先輸入家長 PIN 進入家長模式。'
                      : `刪除失敗：${msg}`,
            );
        },
    });

    // 年級：概念題庫依年級出題（profiles.grade，透過 set_child_grade 設定）
    const setGradeMutation = useMutation({
        mutationFn: async ({ childId, grade }: { childId: string; grade: number | null }) => {
            const { error } = await supabase.rpc('set_child_grade', { p_child_id: childId, p_grade: grade });
            if (error) throw error;
        },
        onSuccess: (_, { childId }) => {
            queryClient.invalidateQueries({ queryKey: ['children'] });
            queryClient.invalidateQueries({ queryKey: ['child_grade', childId] });
        },
        onError: (error) => {
            const msg = error instanceof Error ? error.message : String(error);
            alert(`年級儲存失敗：${msg}\n\n如果是第一次使用，請先在 Supabase SQL Editor 執行 supabase/add_concept_progress.sql。`);
        },
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        createChildMutation.mutate(formData);
    };

    const handleDelete = (child: Profile) => {
        if (confirm(`確定要刪除 ${child.name} 的帳號嗎？\n\n注意：${child.name}的星幣、任務紀錄、學習進度和遊戲存檔都會一起刪除，無法復原。`)) {
            deleteChildMutation.mutate(child.id);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="text-center">
                    <div className="text-6xl mb-4 animate-bounce">⚙️</div>
                    <p className="font-heading text-sm text-ink-soft">載入中...</p>
                </div>
            </div>
        );
    }

    const roomChild = roomChildId ? children?.find((c) => c.id === roomChildId) ?? null : null;

    return (
        <div className="max-w-6xl mx-auto">
            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-white rounded-2xl clay-card">
                        <Users className="text-primary-dark" size={28} />
                    </div>
                    <div>
                        <h2 className="font-heading text-3xl font-bold text-ink">管理孩子帳號</h2>
                        <p className="font-body text-sm text-ink-soft">新增、查看與移除孩子帳號</p>
                    </div>
                </div>

                <button onClick={() => setIsDialogOpen(true)} className="clay-btn py-3 px-6 flex items-center justify-center gap-2 self-start md:self-auto">
                    <Plus size={20} />
                    <span>新增孩子</span>
                </button>
            </div>

            {/* Children Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {children && children.length > 0 ? (
                    children.map((child) => (
                        <div key={child.id} className="clay-card p-5 animate-bounce-in rounded-card">
                            <div className="flex items-start gap-4">
                                <div className="flex flex-col items-center gap-1.5 shrink-0">
                                    <div className="clay-icon-circle bg-white text-4xl" style={{ width: '64px', height: '64px', borderRadius: '18px' }}>
                                        <ProfileAvatar profile={child} className="w-full h-full" />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setAvatarChild(child)}
                                        className="px-2 py-0.5 rounded-full border-2 border-line bg-white font-heading text-xs text-ink cursor-pointer hover:bg-surface"
                                    >
                                        ✏️ 捏臉
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRoomChildId(child.id)}
                                        className="px-2 py-0.5 rounded-full border-2 border-line bg-white font-heading text-xs text-ink cursor-pointer hover:bg-surface"
                                    >
                                        🏠 房間
                                    </button>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h3 className="font-heading font-bold text-2xl mb-1 text-ink">{child.name}</h3>
                                    <p className="font-body text-sm text-gray-500 mt-2">
                                        建立於: {new Date(child.created_at).toLocaleDateString('zh-TW')}
                                    </p>
                                    <label className="mt-3 flex items-center gap-2 font-body text-sm text-ink">
                                        <span className="font-bold">年級</span>
                                        <select
                                            className="rounded-xl border-2 border-indigo-100 bg-white px-2 py-1"
                                            value={child.grade ?? ''}
                                            disabled={setGradeMutation.isPending}
                                            onChange={(e) => setGradeMutation.mutate({ childId: child.id, grade: e.target.value ? Number(e.target.value) : null })}
                                        >
                                            <option value="">未設定</option>
                                            {[2, 3, 4, 5, 6].map((g) => (
                                                <option key={g} value={g}>{g} 年級</option>
                                            ))}
                                        </select>
                                    </label>
                                    <ChildPinSetting child={child} lock={childLocks?.locks.find((l) => l.child_id === child.id)} />
                                </div>
                                <button
                                    onClick={() => handleDelete(child)}
                                    className="p-3 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 transition-colors border-2 border-rose-200"
                                    title="刪除"
                                >
                                    <Trash2 size={16} className="text-red-600" />
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="clay-card text-center py-12 md:col-span-2 lg:col-span-3 rounded-card">
                        <div className="text-6xl mb-4">👶</div>
                        <p className="font-heading text-lg font-bold mb-2 text-ink">尚未新增孩子</p>
                        <p className="font-body text-sm text-gray-600">點擊「新增孩子」開始建立帳號</p>
                    </div>
                )}
            </div>

            {/* Add Child Dialog */}
            <ClayDialog
                isOpen={isDialogOpen}
                onClose={() => {
                    setIsDialogOpen(false);
                    setFormData({ name: '', avatar_url: '👦' });
                }}
                title="新增孩子帳號"
                footer={
                    <div className="flex gap-3 justify-end">
                        <button
                            onClick={() => {
                                setIsDialogOpen(false);
                                setFormData({ name: '', avatar_url: '👦' });
                            }}
                            className="flex-1 py-3 px-4 rounded-2xl bg-gray-100 text-gray-600 border-2 border-gray-300 font-heading font-bold hover:bg-gray-200 transition-colors"
                        >
                            <div className="flex items-center justify-center gap-2">
                                <X size={16} />
                                <span>取消</span>
                            </div>
                        </button>
                        <button type="submit" form="add-child-form" className="flex-1 py-3 px-4 rounded-2xl bg-indigo-500 text-white border-b-4 border-indigo-700 font-heading font-bold hover:brightness-110 active:scale-95 transition-all">
                            <div className="flex items-center justify-center gap-2">
                                <Save size={16} />
                                <span>儲存</span>
                            </div>
                        </button>
                    </div>
                }
            >
                <form id="add-child-form" onSubmit={handleSubmit} className="space-y-4">
                    {/* Name */}
                    <div>
                        <label className="block font-heading font-bold text-sm mb-2 text-ink">孩子的名字 *</label>
                        <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className="w-full px-3 py-3 border-2 border-indigo-100 rounded-2xl text-sm"
                            required
                            placeholder="例：小明"
                        />
                    </div>

                    {/* Avatar */}
                    <div>
                        <label className="block font-heading font-bold text-sm mb-2 text-ink">選擇頭像</label>
                        <div className="grid grid-cols-7 gap-2">
                            {commonEmojis.map((emoji) => (
                                <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => setFormData({ ...formData, avatar_url: emoji })}
                                    className={`text-2xl p-2 border-2 rounded-xl hover:bg-gray-100 transition-colors ${formData.avatar_url === emoji ? 'bg-yellow-200 border-yellow-400' : 'bg-white border-indigo-100'
                                        }`}
                                >
                                    {emoji}
                                </button>
                            ))}
                        </div>
                    </div>
                </form>
            </ClayDialog>

            {roomChild && (
                <Suspense fallback={null}>
                    <RoomFullScreen key={roomChild.id} isOpen onClose={() => setRoomChildId(null)} profile={roomChild} />
                </Suspense>
            )}
            {avatarChild && <AvatarEditor key={avatarChild.id} isOpen onClose={() => setAvatarChild(null)} profile={avatarChild} />}
        </div>
    );
};
