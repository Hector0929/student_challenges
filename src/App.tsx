import { useState, useEffect, lazy, Suspense } from 'react';
import { confirmLeaveUnsaved } from './lib/unsavedChanges';
import { UpdateBanner } from './components/UpdateBanner';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserProvider, useUser } from './contexts/UserContext';
import { FamilyOnboarding } from './pages/FamilyOnboarding';
import { RoleSelection } from './pages/RoleSelection';
import { HomeButton } from './components/HomeButton';
import { useRealtimeSubscription } from './hooks/useRealtime';
import { LogOut, ArrowLeft, Lock, LayoutDashboard, Briefcase, Users, Settings, BookOpen, ChartColumn } from 'lucide-react';
import type { Profile } from './types/database';
import { ForcePinSetup } from './components/ForcePinSetup';
import { ResetPassword } from './pages/ResetPassword';
import { FamilySetup } from './pages/FamilySetup';
import { supabase } from './lib/supabase';
import { ProfileAvatar } from './features/avatar/ProfileAvatar';
import { VisitBanner, VisitBlockedToast } from './features/childLock/VisitBanner';
import './index.css';

// 各頁面分開打包：孩子端不會下載家長頁，家長端也不會下載 3D 群島與怪獸塔
const ChildDashboard = lazy(() => import('./pages/ChildDashboard').then((m) => ({ default: m.ChildDashboard })));
const ParentControl = lazy(() => import('./pages/ParentControl').then((m) => ({ default: m.ParentControl })));
const ParentApproval = lazy(() => import('./pages/ParentApproval').then((m) => ({ default: m.ParentApproval })));
const ChildManagement = lazy(() => import('./pages/ChildManagement').then((m) => ({ default: m.ChildManagement })));
const ParentSettings = lazy(() => import('./pages/ParentSettings').then((m) => ({ default: m.ParentSettings })));
const MasteryReport = lazy(() => import('./features/concepts/MasteryReport').then((m) => ({ default: m.MasteryReport })));
const ConceptPreview = lazy(() => import('./features/concepts/ConceptPreview').then((m) => ({ default: m.ConceptPreview })));

const PageLoading = () => (
  <div className="min-h-[40vh] flex items-center justify-center">
    <div className="text-xl font-heading text-ink-soft animate-pulse">載入中…</div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function AppContent() {
  const { session, user, loginAsChild, visiting, parentNeedsPinSetup, logout, exitProfile, lockParent, loading, familyStatus, markFamilyCreated } = useUser();

  // Enable global realtime updates
  useRealtimeSubscription(user?.id);

  // 從「重設密碼」信件連結回來：Supabase 會送出 PASSWORD_RECOVERY，先讓家長設定新密碼
  const [recovering, setRecovering] = useState(() => {
    try {
      return /type=recovery/.test(window.location.hash);
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  const finishRecovery = () => {
    setRecovering(false);
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      /* 無法改網址就算了 */
    }
  };

  const [view, setView] = useState<'dashboard' | 'control' | 'children' | 'report' | 'concepts' | 'settings'>('dashboard');
  const goView = (next: typeof view) => {
    if (next !== view && !confirmLeaveUnsaved()) return;
    setView(next);
  };
  // Handler for child selection
  // 孩子的主首頁是儀表板；群島從儀表板的入口列進去
  const handleChildSelected = async (child: Profile, options?: { visit?: boolean; pinVerified?: boolean }) => {
    await loginAsChild(child.id, options);
  };

  // 家長模式：RoleSelection 已經透過 loginAsParent 驗證 PIN 並切換身分，這裡不用再做什麼
  const handleParentAuth = () => undefined;

  // Setup automatic refresh at midnight (Taiwan time)
  useEffect(() => {
    const scheduleMiddnightRefresh = () => {
      // Get current time in Taiwan timezone
      const nowInTaiwan = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));

      // Calculate next midnight in Taiwan
      const nextMidnight = new Date(nowInTaiwan);
      nextMidnight.setHours(24, 0, 0, 0); // Set to next day at 00:00:00

      const msUntilMidnight = nextMidnight.getTime() - nowInTaiwan.getTime();


      const timer = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['daily_logs'] });
        queryClient.invalidateQueries({ queryKey: ['quests'] });
        queryClient.invalidateQueries({ queryKey: ['total_points'] });

        // Schedule next refresh
        scheduleMiddnightRefresh();
      }, msUntilMidnight);

      return timer;
    };

    const timer = scheduleMiddnightRefresh();
    return () => {
      clearTimeout(timer);
    };
  }, []); // Remove queryClient dependency as it's stable

  if (loading) {
    // ... loading UI
    return (
      <div className="min-h-screen bg-surface-page flex items-center justify-center">
        <div className="text-xl font-heading text-ink-soft animate-pulse">載入中…</div>
      </div>
    );
  }

  // 0. 重設密碼
  if (recovering && session) {
    return <ResetPassword onDone={finishRecovery} />;
  }

  // 1. Not Authenticated
  if (!session) {
    return <FamilyOnboarding />;
  }

  // 1.5 用 Google 第一次登入：還沒有家庭，先設定家庭
  if (familyStatus === 'unknown') {
    return (
      <div className="min-h-screen bg-surface-page flex items-center justify-center">
        <div className="text-xl font-heading text-ink-soft animate-pulse">載入中…</div>
      </div>
    );
  }
  if (familyStatus === 'missing') {
    return <FamilySetup email={session.user.email ?? ''} onCreated={markFamilyCreated} onSignOut={() => void logout()} />;
  }

  // 2. Authenticated but No Role
  if (!user) {
    return (
      <RoleSelection
        onChildSelected={handleChildSelected}
        onParentAuthenticated={handleParentAuth}
      />
    );
  }

  // 3. Parent, or child dashboard
  return (
    <div className="min-h-screen py-8 px-4 relative overflow-clip"
      style={{ background: 'var(--bg-sky)' }}>
      {/* Header / Logout Area */}
      <div className="max-w-5xl mx-auto mb-4 flex flex-wrap justify-between items-center gap-2 bg-surface px-3 py-2 rounded-card border-2 border-line shadow-soft relative z-50">
        <div className="font-heading text-sm flex items-center gap-2">
          {/* Header Text Logic */}
          {user.role === 'parent' ? (
            <div className="flex items-center gap-2">
              <span className="text-xl">🛡️</span>
              <span className="font-bold">{user.name}</span>
              <span className="text-ink-muted text-xs font-body">(家長)</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <ProfileAvatar profile={user} className="w-8 h-8" emojiClassName="text-xl" />
              <span className="font-bold">{user.name}</span>
              <span className="text-ink-muted text-xs font-body">{visiting ? '(參觀中 👀)' : '(小小冒險家)'}</span>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          {user.role === 'parent' && (
            <button
              onClick={lockParent}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-control border-2 transition-colors font-heading text-xs cursor-pointer bg-amber-50 border-amber-200 text-ink hover:bg-amber-100"
              title="登出家長 (需要重新輸入PIN)"
            >
              <Lock size={14} />
              <span>登出家長</span>
            </button>
          )}

          {/* Exit Profile (Back to Role Selection) */}
          <button
            onClick={exitProfile}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-control border-2 transition-colors font-heading text-xs cursor-pointer bg-white border-line text-ink hover:bg-surface"
            title={user.role === 'parent' ? '保持登入並切換' : '切換角色'}
          >
            <ArrowLeft size={14} />
            <span>{user.role === 'parent' ? '保持登入' : '切換角色'}</span>
          </button>

          {/* 登出整個家庭帳號：只在家長模式出現，孩子的畫面不放 */}
          {user.role === 'parent' && (
          <button
            onClick={() => logout()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-control border-2 transition-colors font-heading text-xs cursor-pointer bg-white border-red-200 text-danger-dark hover:bg-red-50"
            title="登出系統"
          >
            <LogOut size={14} />
            <span>登出系統</span>
          </button>
          )}
        </div>
      </div>

      {user.role === 'child' && visiting && <VisitBanner name={user.name} onLeave={exitProfile} />}
      {user.role === 'child' && <VisitBlockedToast />}

      {user.role === 'child' ? (
        <Suspense fallback={<PageLoading />}>
          <ChildDashboard userId={user.id} onGoHome={exitProfile} />
        </Suspense>
      ) : (
        <>
          {/* Parent View Toggle */}
          <div className="max-w-6xl mx-auto mb-6">
            <div className="clay-tab-switch w-full sm:w-fit p-1 overflow-x-auto">
              <button
                onClick={() => goView('dashboard')}
                className={view === 'dashboard' ? 'active' : ''}
              >
                <LayoutDashboard size={16} />
                孩子進度
              </button>
              <button
                onClick={() => goView('control')}
                className={view === 'control' ? 'active' : ''}
              >
                <Briefcase size={16} />
                任務管理
              </button>
              <button
                onClick={() => goView('children')}
                className={view === 'children' ? 'active' : ''}
              >
                <Users size={16} />
                管理孩子
              </button>
              <button
                onClick={() => goView('report')}
                className={view === 'report' ? 'active' : ''}
              >
                <ChartColumn size={16} />
                學習報表
              </button>
              <button
                onClick={() => goView('concepts')}
                className={view === 'concepts' ? 'active' : ''}
              >
                <BookOpen size={16} />
                題庫預覽
              </button>
              <button
                onClick={() => goView('settings')}
                className={view === 'settings' ? 'active' : ''}
              >
                <Settings size={16} />
                設定
              </button>
            </div>
          </div>

          {parentNeedsPinSetup && <ForcePinSetup />}

          <Suspense fallback={<PageLoading />}>
          {view === 'dashboard' ? (
            <ParentApproval />
          ) : view === 'control' ? (
            <ParentControl />
          ) : view === 'children' ? (
            <ChildManagement />
          ) : view === 'report' ? (
            <MasteryReport />
          ) : view === 'concepts' ? (
            <ConceptPreview />
          ) : (
            <ParentSettings />
          )}
          </Suspense>
        </>
      )}

      {/* Global Home Button - visible when user is logged in */}
      <HomeButton onClick={exitProfile} show={true} />
    </div>
  );
}

// dev 專用：截學習縮圖的預覽頁（production 打包時整段會被移除）
const LearningCoverPreview = import.meta.env.DEV
  ? lazy(() => import('./dev/LearningCoverPreview').then((m) => ({ default: m.LearningCoverPreview })))
  : null;

function App() {
  if (LearningCoverPreview && window.location.pathname === '/__cover') {
    return (
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={<PageLoading />}>
          <LearningCoverPreview />
        </Suspense>
      </QueryClientProvider>
    );
  }
  return (
    <QueryClientProvider client={queryClient}>
      <UserProvider>
        <AppContent />
      </UserProvider>
      <UpdateBanner />
    </QueryClientProvider>
  );
}

export default App;
