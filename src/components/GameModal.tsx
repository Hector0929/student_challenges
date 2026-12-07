import React, { useState, useEffect, useRef } from 'react';
import { isVisiting, notifyVisitBlocked } from '../lib/visitMode';
import { createPortal } from 'react-dom';
import { X, Star, Clock, Play, PauseCircle, ArrowLeft, Home, Square } from 'lucide-react';
import { RPGDialog } from './RPGDialog';
import { GAME_COST, GAME_DURATION_SECONDS } from '../lib/constants';
import { useGameWindowController } from '../hooks/useGameWindowController';
import { useGameSaveBridge } from '../hooks/useGameSaveBridge';
import { formatStars } from '../lib/formatStars';
import { formatGameTime, type GameTimeBudget } from '../hooks/useDailyGameTime';

// Session persistence: preserve remaining paid game time across modal open/close
const getSessionKey = (gameId: string) => `gameSession_${gameId}`;

const saveGameSession = (gameId: string, remainingSeconds: number) => {
    try {
        localStorage.setItem(getSessionKey(gameId), JSON.stringify({ endTime: Date.now() + remainingSeconds * 1000 }));
    } catch { /* ignore */ }
};

const loadGameSession = (gameId: string): number | null => {
    try {
        const raw = localStorage.getItem(getSessionKey(gameId));
        if (!raw) return null;
        const { endTime } = JSON.parse(raw) as { endTime: number };
        const remaining = Math.ceil((endTime - Date.now()) / 1000);
        if (remaining > 0) return remaining;
        localStorage.removeItem(getSessionKey(gameId));
        return null;
    } catch {
        return null;
    }
};

const clearGameSession = (gameId: string) => {
    try { localStorage.removeItem(getSessionKey(gameId)); } catch { /* ignore */ }
};

interface GameModalProps {
    isOpen: boolean;
    onClose: () => void;
    gameUrl: string;
    gameName: string;
    /** 遊戲封面截圖：確認畫面用來取代 🎮 */
    gameCover?: string;
    /** 一句話說明怎麼玩 */
    gameDescription?: string;
    gameId: string;
    userId: string;
    starBalance: number;
    onSpendStars: () => Promise<boolean>;
    onRefreshBalance: () => void;
    mode?: 'play' | 'practice'; // New prop
    practiceRewardStars?: number;
    onPracticeComplete?: (stars: number) => Promise<void> | void;
    /** 回傳伺服器實際發出的星幣（到每日上限會比要求的少） */
    onEarnStars?: (amount: number, description?: string, gameId?: string) => Promise<{ awarded: number; requested: number } | void> | void;
    onGoHome?: () => void;
    embeddedContent?: React.ReactNode;
    /** 每天的遊戲時間上限（只用在 play；學習的 practice 不算） */
    gameTime?: GameTimeBudget;
}

/** limit：今天的遊戲時間用完了 */
type GamePhase = 'confirm' | 'playing' | 'paused' | 'timeup' | 'insufficient' | 'limit';

// Helper Components (Extracted to prevent re-mounting)
const btnBase = "px-6 py-3 font-heading text-sm rounded-2xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed active:translate-y-1";
const btnPrimary = "clay-btn w-full sm:w-auto";
const btnSecondary = "clay-btn-secondary w-full sm:w-auto";
const btnGreen = "bg-green-500 hover:bg-green-600 text-white shadow-[0_4px_0_0_#15803d] active:shadow-none";

const TopHUD = ({
    gameName,
    timeRemaining,
    progressPercent,
    onPauseGame,
    onBack,
    onEndGame,
    onGoHome,
}: {
    gameName: string;
    timeRemaining: number;
    progressPercent: number;
    onPauseGame: () => void;
    onBack: () => void;
    onEndGame: () => void;
    onGoHome: () => void;
}) => {
    const formatTime = (seconds: number): string => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className="bg-white border-b-4 border-indigo-100 p-2 sm:p-3 flex items-center justify-between shadow-sm z-10 shrink-0 gap-2">
            <div className="flex items-center gap-2 min-w-0">
                <button
                    onClick={onBack}
                    className="p-2 rounded-xl border-2 border-indigo-100 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors"
                    aria-label="返回"
                    title="返回"
                >
                    <ArrowLeft size={18} />
                </button>
                <span className="font-heading text-indigo-900 text-xs sm:text-sm truncate max-w-[90px] sm:max-w-[180px]">{gameName}</span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 bg-indigo-900 rounded-full py-1.5 sm:py-2 px-2.5 sm:px-4 shadow-lg">
                <Clock size={18} className={`${timeRemaining <= 30 ? 'text-red-400 animate-pulse' : 'text-yellow-400'}`} />
                <div className="flex flex-col items-start w-16">
                    <span className={`font-heading text-base sm:text-lg leading-none ${timeRemaining <= 30 ? 'text-red-400' : 'text-white'}`}>
                        {formatTime(timeRemaining)}
                    </span>
                </div>
                <div className="w-16 h-2 bg-indigo-800 rounded-full overflow-hidden">
                    <div
                        className={`h-full transition-all duration-1000 ${timeRemaining <= 30 ? 'bg-red-500' : 'bg-yellow-400'}`}
                        style={{ width: `${progressPercent}%` }}
                    />
                </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2">
                <button
                    onClick={onPauseGame}
                    className="p-2 rounded-xl border-2 border-yellow-100 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 transition-colors"
                    aria-label="暫停"
                    title="暫停"
                >
                    <PauseCircle size={18} />
                </button>
                <button
                    onClick={onEndGame}
                    className="p-2 rounded-xl border-2 border-rose-100 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors"
                    aria-label="停止"
                    title="停止"
                >
                    <Square size={18} />
                </button>
                <button
                    onClick={onGoHome}
                    className="p-2 rounded-xl border-2 border-blue-100 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                    aria-label="回首頁"
                    title="回首頁"
                >
                    <Home size={18} />
                </button>
            </div>
        </div>
    );
};

const PausedOverlay = ({
    onResume,
    onEndGame
}: {
    onResume: () => void;
    onEndGame: () => void;
}) => {
    return (
        <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center animate-fade-in">
            <div className="text-center p-6 clay-card max-w-md w-full mx-4 animate-bounce-in bg-white">
                <div className="text-6xl mb-3">⏸️</div>
                <h3 className="font-heading text-2xl mb-2 text-ink">已暫停</h3>
                <p className="mb-6 font-heading text-sm text-ink-soft">可以繼續練習，或結束本次遊戲</p>

                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <button onClick={onEndGame} className={`${btnBase} ${btnSecondary} w-full sm:w-auto`}>
                        <div className="flex items-center justify-center gap-2">
                            <X size={18} />
                            <span>結束</span>
                        </div>
                    </button>
                    <button onClick={onResume} className={`${btnBase} ${btnGreen} w-full sm:w-auto`}>
                        <div className="flex items-center justify-center gap-2 px-2">
                            <Play size={18} fill="currentColor" />
                            <span>繼續</span>
                        </div>
                    </button>
                </div>
            </div>
        </div>
    );
};

const TimeUpOverlay = ({
    timeLeft,
    starBalance,
    onEndGame,
    onStartGame,
    isProcessing
}: {
    /** 今天的遊戲時間還剩幾秒；null＝家長沒設上限 */
    timeLeft: number | null;
    starBalance: number;
    onEndGame: () => void;
    onStartGame: () => void;
    isProcessing: boolean;
}) => {
    return (
        <div className="absolute inset-0 z-50 bg-white/60 backdrop-blur-md flex items-center justify-center animate-fade-in">
            <div className="text-center p-8 clay-card max-w-lg w-full mx-4 animate-bounce-in bg-white">
                <div className="relative inline-block mb-4">
                    <div className="text-8xl animate-bounce">⏰</div>
                </div>

                <h3 className="font-heading text-3xl mb-2 text-ink">時間到囉！</h3>
                <p className="mb-8 font-heading text-sm text-ink-soft">玩得開心嗎？休息一下還是繼續挑戰？</p>
                {timeLeft !== null && timeLeft > 0 && timeLeft < GAME_DURATION_SECONDS && (
                    <p role="note" className="-mt-6 mb-6 font-heading text-sm text-amber-700">今天的遊戲時間只剩 {formatGameTime(timeLeft)}，時間到會直接結束。</p>
                )}

                <div className="bg-white/50 rounded-3xl p-6 mb-8 border-4 border-indigo-100 shadow-inner">
                    <div className="text-sm mb-2 font-bold text-ink-soft">再玩 3 分鐘只需要</div>
                    <div className="flex items-center justify-center gap-2">
                        <Star className="text-yellow-500" fill="currentColor" size={32} />
                        <span className="font-heading text-4xl text-ink">{GAME_COST}</span>
                    </div>
                    <div className="mt-4 pt-4 border-t border-indigo-100 flex justify-between px-4 text-sm">
                        <span style={{ color: 'var(--color-text-muted)' }}>目前餘額</span>
                        <span className="font-heading text-yellow-600">{formatStars(starBalance)} ⭐</span>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <button onClick={onEndGame} className={`${btnBase} ${btnSecondary} w-full sm:w-auto`}>
                        <div className="flex items-center justify-center gap-2">
                            <X size={20} />
                            <span>結束休息</span>
                        </div>
                    </button>

                    {timeLeft !== null && timeLeft <= 0 ? (
                        <button disabled className={`${btnBase} ${btnSecondary} w-full sm:w-auto opacity-50 cursor-not-allowed`}>
                            <span>今天的遊戲時間用完了</span>
                        </button>
                    ) : starBalance >= GAME_COST ? (
                        <button onClick={onStartGame} disabled={isProcessing} className={`${btnBase} ${btnGreen} w-full sm:w-auto`}>
                            <div className="flex items-center justify-center gap-2 px-4">
                                <Play size={20} fill="currentColor" />
                                <span className="text-lg">繼續玩 !</span>
                            </div>
                        </button>
                    ) : (
                        <button disabled className={`${btnBase} ${btnSecondary} w-full sm:w-auto opacity-50 cursor-not-allowed`}>
                            <span>餘額不足 😢</span>
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export const GameModal: React.FC<GameModalProps> = ({
    isOpen,
    onClose,
    onGoHome,
    gameUrl,
    gameName,
    gameCover,
    gameDescription,
    gameId,
    userId,
    starBalance,
    onSpendStars,
    onRefreshBalance,
    mode = 'play',
    practiceRewardStars = 0,
    onPracticeComplete,
    onEarnStars,
    embeddedContent,
    gameTime,
}) => {
    // 學習（practice）不算進每天的遊戲時間
    const budget = mode === 'play' ? gameTime : undefined;
    const budgetRef = useRef(budget);
    useEffect(() => {
        budgetRef.current = budget;
    });
    const [phase, setPhase] = useState<GamePhase>('confirm');
    const [timeRemaining, setTimeRemaining] = useState(GAME_DURATION_SECONDS);
    const [isProcessing, setIsProcessing] = useState(false);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const hasInitialized = useRef(false);
    const endTimeRef = useRef<number>(0);
    const starBalanceRef = useRef(starBalance);
    const timeRemainingRef = useRef(GAME_DURATION_SECONDS);
    const phaseRef = useRef<GamePhase>('confirm');
    const practiceRewardHandledRef = useRef(false);

    // iframe 遊戲透過 postMessage 讀寫雲端存檔（跨裝置同步）
    useGameSaveBridge(iframeRef, userId, isOpen);
    const [showRewardFx, setShowRewardFx] = useState(false);
    const isImmersivePhase = phase === 'playing' || phase === 'paused' || phase === 'timeup';
    const handledSettlementIdsRef = useRef<Set<string>>(new Set());
    /** 今天從遊戲得到的星幣到上限了：在遊戲畫面上方提示一下 */
    const [capNotice, setCapNotice] = useState(false);

    const clearTimer = React.useCallback(() => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const {
        handleEndGame,
        handleGoHome,
        resetGuards,
    } = useGameWindowController({
        isOpen,
        isImmersivePhase,
        onClose,
        onGoHome,
        clearTimer,
    });

    const playPracticeRewardSound = () => {
        try {
            const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;

            const ctx = new AudioCtx();
            const now = ctx.currentTime;
            const notes = [523.25, 659.25, 783.99]; // C5, E5, G5

            notes.forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.0001, now + i * 0.12);
                gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.12 + 0.03);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.18);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + i * 0.12);
                osc.stop(now + i * 0.12 + 0.2);
            });

            setTimeout(() => {
                ctx.close().catch(() => undefined);
            }, 800);
        } catch (error) {
            console.warn('Practice reward sound blocked:', error);
        }
    };

    // Keep refs in sync
    useEffect(() => { starBalanceRef.current = starBalance; }, [starBalance]);
    useEffect(() => { timeRemainingRef.current = timeRemaining; }, [timeRemaining]);
    useEffect(() => { phaseRef.current = phase; }, [phase]);

    // 1. Body Scroll Lock & Phase Reset (Logic Cleanup Fix)
    // Removed starBalance from dependencies to prevent unintended timer cleanup on balance updates
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            document.body.dataset.gameModalOpen = 'true';
            if (!hasInitialized.current) {
                hasInitialized.current = true;
                practiceRewardHandledRef.current = false;

                if (mode === 'practice') {
                    setTimeRemaining(GAME_DURATION_SECONDS);
                    setPhase('confirm');
                } else {
                    // Check if there's remaining paid time from a previous session
                    const savedRemaining = loadGameSession(gameId);
                    if (budgetRef.current?.exhausted) {
                        setPhase('limit');
                    } else if (savedRemaining !== null && savedRemaining > 0) {
                        setTimeRemaining(savedRemaining);
                        setPhase('playing');
                    } else {
                        setTimeRemaining(GAME_DURATION_SECONDS);
                        setPhase(starBalanceRef.current < GAME_COST ? 'insufficient' : 'confirm');
                    }
                }
            }
        } else {
            // Save session if user exits mid-game (so they can resume later)
            if (mode !== 'practice' && (phaseRef.current === 'playing' || phaseRef.current === 'paused') && timeRemainingRef.current > 0) {
                saveGameSession(gameId, timeRemainingRef.current);
            }
            document.body.style.overflow = 'unset';
            delete document.body.dataset.gameModalOpen;
            hasInitialized.current = false;
            setPhase('confirm');
            resetGuards();
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
        }
        return () => {
            document.body.style.overflow = 'unset';
            delete document.body.dataset.gameModalOpen;
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }
        };
    }, [isOpen, mode, gameId, resetGuards]);

    // 2. Focus Management
    useEffect(() => {
        if (phase === 'playing' && iframeRef.current) {
            setTimeout(() => {
                iframeRef.current?.focus();
            }, 100);
        }
    }, [phase]);

    // 2.2 Tell the iframe game to pause/resume: paused or time-up freezes the game until the player continues
    useEffect(() => {
        if (!isImmersivePhase) return;
        const target = iframeRef.current?.contentWindow;
        if (!target) return;
        const type = phase === 'playing' ? 'QUESTMON_RESUME' : 'QUESTMON_PAUSE';
        target.postMessage({ type, reason: phase }, window.location.origin);
    }, [phase, isImmersivePhase]);

    // 2.5 Receive in-game settlement rewards from iframe games
    useEffect(() => {
        if (!isOpen || mode !== 'play' || !onEarnStars) return;

        const onMessage = async (event: MessageEvent) => {
            if (event.source !== iframeRef.current?.contentWindow) return;
            if (event.origin !== window.location.origin) return;

            const data = event.data as {
                type?: string;
                txId?: string;
                amount?: number;
                gameId?: string;
                description?: string;
            };

            if (!data || data.type !== 'QUESTMON_EARN_STARS') return;

            // 有 txId 的遊戲：同一筆只算一次。沒有 txId 的遊戲（每打中一下 +1）每則訊息都要算，
            // 不能用「遊戲＋金額」當作重複判斷，否則第二次 +1 之後都會被吃掉
            if (data.txId) {
                if (handledSettlementIdsRef.current.has(data.txId)) return;
                handledSettlementIdsRef.current.add(data.txId);
            }

            const amount = Number(data.amount ?? 0);
            if (!Number.isFinite(amount) || amount <= 0) return;

            try {
                const result = await onEarnStars(amount, data.description, data.gameId ?? gameId);
                if (result && result.awarded < result.requested) {
                    setCapNotice(true);
                    window.setTimeout(() => setCapNotice(false), 4000);
                }
                onRefreshBalance();
            } catch (error) {
                console.error('[GameModal] Failed to process settlement stars:', error);
            }
        };

        window.addEventListener('message', onMessage);
        return () => {
            window.removeEventListener('message', onMessage);
        };
    }, [isOpen, mode, onEarnStars, gameId, onRefreshBalance]);

    // 3. Timer Logic (Wall-clock)
    useEffect(() => {
        if (phase === 'playing') {
            endTimeRef.current = Date.now() + Math.max(0, timeRemaining) * 1000;
            let lastTick = Date.now();

            timerRef.current = setInterval(() => {
                const now = Date.now();
                const msRemaining = endTimeRef.current - now;
                const secondsRemaining = Math.max(0, Math.ceil(msRemaining / 1000));

                setTimeRemaining(secondsRemaining);

                // 每天的遊戲時間：記下玩了多久，用完就停（開始前已經提醒過「時間到會直接結束」）
                const b = budgetRef.current;
                if (b?.limited) {
                    const played = Math.min(5, (now - lastTick) / 1000);
                    b.track(played);
                    if (b.remainingSeconds - played <= 0) {
                        clearGameSession(gameId);
                        setPhase('limit');
                        if (timerRef.current) {
                            clearInterval(timerRef.current);
                            timerRef.current = null;
                        }
                        return;
                    }
                }
                lastTick = now;

                if (secondsRemaining <= 0) {
                    clearGameSession(gameId); // Session expired naturally, clear it
                    setPhase('timeup');
                    if (timerRef.current) {
                        clearInterval(timerRef.current);
                        timerRef.current = null;
                    }
                }
            }, 500);
        }

        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
        };
        // timeRemaining 只在進入 playing 時讀一次當起點；放進依賴會讓計時器每秒重開
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase, gameId]);

    // Practice reward: every completed 3-minute learning round gives stars
    useEffect(() => {
        if (mode !== 'practice' || phase !== 'timeup' || !onPracticeComplete || practiceRewardStars <= 0 || practiceRewardHandledRef.current) {
            return;
        }

        practiceRewardHandledRef.current = true;
        setShowRewardFx(true);
        playPracticeRewardSound();
        const fxTimer = setTimeout(() => setShowRewardFx(false), 1400);
        Promise.resolve(onPracticeComplete(practiceRewardStars)).catch((error) => {
            console.error('Failed to grant practice reward:', error);
        });
        return () => clearTimeout(fxTimer);
    }, [mode, phase, onPracticeComplete, practiceRewardStars]);

    const progressPercent = (timeRemaining / GAME_DURATION_SECONDS) * 100;

    const handleStartGame = async () => {
        if (isVisiting()) {
            notifyVisitBlocked();
            return;
        }
        if (budget?.exhausted) {
            setPhase('limit');
            return;
        }
        if (starBalance < GAME_COST) {
            setPhase('insufficient');
            return;
        }

        setIsProcessing(true);
        try {
            const success = await onSpendStars();
            if (success) {
                setTimeRemaining(GAME_DURATION_SECONDS);
                setPhase('playing');
                onRefreshBalance();
            } else {
                // False should only represent true insufficient balance from caller.
                setPhase('insufficient');
            }
        } catch (error) {
            console.error('Failed to spend stars:', error);
            const message = error instanceof Error ? error.message : '扣除星幣失敗，請重試';
            alert(message);
            setPhase('confirm');
        } finally {
            setIsProcessing(false);
        }
    };

    const handlePauseGame = () => {
        setPhase('paused');
    };

    const handleResumeGame = () => {
        setPhase('playing');
    };

    const renderContent = () => {
        if (phase === 'playing' || phase === 'paused' || phase === 'timeup') {
            return (
                <div className={`flex flex-col ${isImmersivePhase ? 'h-full rounded-none sm:rounded-2xl' : 'h-[78dvh] sm:h-[82vh] rounded-xl'} bg-indigo-50 overflow-hidden relative`}>
                    <TopHUD
                        gameName={gameName}
                        timeRemaining={timeRemaining}
                        progressPercent={progressPercent}
                        onPauseGame={handlePauseGame}
                        onBack={handleEndGame}
                        onEndGame={handleEndGame}
                        onGoHome={handleGoHome}
                    />

                    {phase === 'paused' && (
                        <div className="z-20 bg-amber-100 border-b-2 border-amber-300 px-3 py-2 text-center">
                            <span className="font-heading text-xs text-amber-700">⏸ 畫面已凍結（暫停中）</span>
                        </div>
                    )}

                    {/* Game Area */}
                    <div className="flex-1 min-h-0 overflow-hidden bg-gray-900 relative">
                        {embeddedContent ? (
                            <div
                                className="w-full h-full overflow-y-auto"
                                style={{ pointerEvents: phase === 'playing' ? 'auto' : 'none' }}
                            >
                                {embeddedContent}
                            </div>
                        ) : (
                            <iframe
                                ref={iframeRef}
                                src={userId ? `${gameUrl}${gameUrl.includes('?') ? '&' : '?'}userId=${encodeURIComponent(userId)}` : gameUrl}
                                className="w-full h-full border-none"
                                title={gameName}
                                allow="fullscreen"
                                style={{
                                    display: 'block',
                                    pointerEvents: phase === 'playing' ? 'auto' : 'none'
                                }}
                            />
                        )}
                    </div>

                    {/* Overlays */}
                    {phase === 'paused' && (
                        <PausedOverlay
                            onResume={handleResumeGame}
                            onEndGame={handleEndGame}
                        />
                    )}

                    {phase === 'timeup' && (
                        mode === 'practice' ? (
                            <div className="absolute inset-0 z-50 bg-white/60 backdrop-blur-md flex items-center justify-center animate-fade-in">
                                <div className="text-center p-8 clay-card max-w-lg w-full mx-4 animate-bounce-in bg-white">
                                    {showRewardFx && (
                                        <>
                                            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                                                <div className="absolute left-[18%] top-[24%] text-3xl animate-bounce">⭐</div>
                                                <div className="absolute left-[50%] top-[14%] text-2xl animate-ping">✨</div>
                                                <div className="absolute right-[18%] top-[28%] text-3xl animate-bounce">🌟</div>
                                                <div className="absolute left-[32%] bottom-[24%] text-2xl animate-ping">✨</div>
                                                <div className="absolute right-[30%] bottom-[20%] text-2xl animate-bounce">⭐</div>
                                            </div>
                                            <div className="absolute left-1/2 -translate-x-1/2 top-4 px-4 py-2 rounded-full bg-green-100 border-2 border-green-300 animate-bounce">
                                                <span className="font-heading text-xs text-green-700">🎉 學習獎勵已發送</span>
                                            </div>
                                        </>
                                    )}

                                    <div className="text-7xl mb-3">🎓</div>
                                    <h3 className="font-heading text-2xl mb-2 text-ink">學習完成！</h3>
                                    <p className="mb-4 font-heading text-sm text-ink-soft">你完成了 3 分鐘學習</p>

                                    {practiceRewardStars > 0 && (
                                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-yellow-100 border-2 border-yellow-300 mb-6">
                                            <Star className="text-yellow-500" fill="currentColor" size={18} />
                                            <span className="font-heading text-sm">+{practiceRewardStars} 星幣</span>
                                        </div>
                                    )}

                                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                                        <button onClick={handleEndGame} className={`${btnBase} ${btnSecondary} w-full sm:w-auto`}>
                                            結束學習
                                        </button>
                                        <button
                                            onClick={() => {
                                                practiceRewardHandledRef.current = false;
                                                setTimeRemaining(GAME_DURATION_SECONDS);
                                                setPhase('playing');
                                            }}
                                            className={`${btnBase} ${btnGreen} w-full sm:w-auto`}
                                        >
                                            繼續學習
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <TimeUpOverlay
                                timeLeft={budget?.limited ? budget.remainingSeconds : null}
                                starBalance={starBalance}
                                onEndGame={handleEndGame}
                                onStartGame={handleStartGame}
                                isProcessing={isProcessing}
                            />
                        )
                    )}

                    {/* Low Time Warning */}
                    {phase === 'playing' && timeRemaining <= 10 && timeRemaining > 0 && (
                        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
                            <div className="text-9xl font-heading text-red-500 opacity-20 animate-ping">
                                {timeRemaining}
                            </div>
                        </div>
                    )}
                </div>
            );
        }

        switch (phase) {
            case 'confirm': {
                const isPractice = mode === 'practice';

                return (
                    <div className="text-center py-6 px-4">
                        {gameCover ? (
                            <img src={gameCover} alt={`${gameName} 遊戲畫面`} className="w-full max-w-sm mx-auto aspect-[16/10] object-cover rounded-card border-2 border-line shadow-soft mb-5" />
                        ) : (
                            <div className="relative inline-block mb-6">
                                <div className="absolute inset-0 bg-blue-200 rounded-full blur-xl opacity-50 animate-pulse"></div>
                                <div className="relative text-7xl transform hover:scale-110 transition-transform duration-300 cursor-pointer">🎮</div>
                            </div>
                        )}

                        <h3 className="font-heading text-2xl font-bold mb-1 text-ink">{gameName}</h3>
                        <p className="text-sm mb-6 font-body text-ink-soft">
                            {gameDescription ?? (isPractice ? '準備好開始學習了嗎？加油！' : '準備好開始挑戰了嗎？')}
                        </p>

                        {!isPractice && (
                            <>
                                <div className="bg-white/80 rounded-3xl p-6 mb-8 shadow-clay border-4 border-indigo-100 transform hover:-translate-y-1 transition-transform">
                                    <div className="flex items-center justify-center gap-3 mb-2">
                                        <div className="bg-yellow-400 p-3 rounded-2xl shadow-inner">
                                            <Star className="text-white" fill="currentColor" size={28} />
                                        </div>
                                        <span className="font-heading text-4xl text-ink">{GAME_COST}</span>
                                    </div>
                                    <div className="font-heading text-sm text-ink-muted">星幣 / 3分鐘</div>
                                </div>

                                {budget?.limited && (
                                    <p role="note" className="-mt-4 mb-6 font-heading text-sm text-amber-700">
                                        ⏳ 今天的遊戲時間還剩 {formatGameTime(budget.remainingSeconds)}
                                        {budget.remainingSeconds < GAME_DURATION_SECONDS ? '，時間到會直接結束' : ''}
                                    </p>
                                )}
                                <div className="flex justify-center gap-8 mb-8 text-sm font-bold">
                                    <div className="text-center">
                                        <div className="text-gray-400 text-xs mb-1">目前擁有</div>
                                        <div className="font-heading text-xl text-yellow-500">{formatStars(starBalance)}</div>
                                    </div>
                                    <div className="w-px bg-gray-200"></div>
                                    <div className="text-center">
                                        <div className="text-gray-400 text-xs mb-1">付費後剩餘</div>
                                        <div className={`font-heading text-xl ${starBalance - GAME_COST < 0 ? 'text-red-500' : 'text-green-500'}`}>
                                            {formatStars(starBalance - GAME_COST)}
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}

                        <div className="flex gap-4 justify-center">
                            <button onClick={handleEndGame} className={`${btnBase} ${btnSecondary}`}>
                                <span className="text-gray-500">下次再玩</span>
                            </button>
                            {isPractice ? (
                                <button
                                    onClick={() => {
                                        if (isVisiting()) {
                                            notifyVisitBlocked();
                                            return;
                                        }
                                        practiceRewardHandledRef.current = false;
                                        setTimeRemaining(GAME_DURATION_SECONDS);
                                        setPhase('playing');
                                    }}
                                    className={`${btnBase} ${btnGreen} px-8 w-48`}
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <Play size={24} fill="currentColor" />
                                        <span className="text-lg pt-1">開始練習!</span>
                                    </div>
                                </button>
                            ) : (
                                <button
                                    onClick={handleStartGame}
                                    disabled={isProcessing}
                                    className={`${btnBase} ${btnPrimary} px-8 w-48`}
                                >
                                    <div className="flex items-center justify-center gap-2">
                                        <Play size={24} fill="currentColor" />
                                        <span className="text-lg pt-1">{isProcessing ? '啟動中...' : '開始遊戲!'}</span>
                                    </div>
                                </button>
                            )}
                        </div>
                    </div>
                );
            }

            case 'limit':
                return (
                    <div className="text-center py-8 px-4">
                        <div className="text-8xl mb-4">🌙</div>
                        <h3 className="font-heading text-2xl mb-2 text-ink">今天的遊戲時間用完了</h3>
                        <p className="font-body text-sm text-ink-soft mb-6">
                            爸媽設定每天最多玩 {budget?.limitMinutes ?? ''} 分鐘（遊戲和怪獸塔一起算）。
                            <br />
                            明天再來玩吧！學習書桌和英文練習還是可以用喔。
                        </p>
                        <button onClick={handleEndGame} className={`${btnBase} ${btnPrimary} w-full`}>
                            好，明天再玩
                        </button>
                    </div>
                );

            case 'insufficient':
                return (
                    <div className="text-center py-8 px-4">
                        <div className="text-8xl mb-4 animate-float">😢</div>
                        <h3 className="font-heading text-2xl mb-2 text-danger">星幣不夠了...</h3>

                        <div className="bg-white/90 rounded-2xl p-6 shadow-clay border-2 border-red-100 mb-6 mx-auto max-w-xs">
                            <div className="flex justify-between items-center mb-2">
                                <span className="text-sm text-ink-muted">需要</span>
                                <span className="font-heading text-red-500">{GAME_COST} ⭐</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-ink-muted">擁有</span>
                                <span className="font-heading text-ink">{formatStars(starBalance)} ⭐</span>
                            </div>
                        </div>

                        <div className="bg-yellow-50 border-4 border-dashed border-yellow-200 rounded-3xl p-6 mb-8">
                            <h4 className="font-bold mb-2 text-accent">💡 如何獲得星幣？</h4>
                            <ul className="text-left text-sm space-y-2 text-ink-soft">
                                <li className="flex items-center gap-3 bg-white/50 p-2 rounded-xl">
                                    <span className="text-xl">📅</span> 完成每日任務
                                </li>
                                <li className="flex items-center gap-3 bg-white/50 p-2 rounded-xl">
                                    <span className="text-xl">🧹</span> 幫忙做家事
                                </li>
                            </ul>
                        </div>

                        <button onClick={handleEndGame} className={`${btnBase} ${btnPrimary} w-full`}>
                            我知道了，去解任務！
                        </button>
                    </div>
                );
        }
    };

    if (!isOpen) {
        return null;
    }

    const modalTree = isImmersivePhase ? (
        <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-[1px] p-0 sm:p-3">
            <div className="w-full h-full sm:max-w-6xl sm:mx-auto sm:h-[calc(100dvh-1.5rem)]">
                {renderContent()}
            </div>
        </div>
    ) : (
        <RPGDialog
            isOpen={isOpen}
            onClose={handleEndGame}
            title={phase === 'limit' ? '🌙 休息時間' : phase === 'confirm' || phase === 'insufficient' ? (mode === 'practice' ? '📚 學習時間' : '🎮 遊戲付費') : `🎮 ${gameName}`}
        >
            {renderContent()}
        </RPGDialog>
    );

    const withNotice = (
        <>
            {modalTree}
            {capNotice && (
                <div role="status" className="fixed top-4 left-1/2 -translate-x-1/2 z-[130] px-4 py-2 rounded-full bg-amber-100 border-2 border-amber-300 text-amber-900 text-sm font-heading shadow-soft">
                    今天從遊戲得到的星幣已經到上限囉，明天再來！
                </div>
            )}
        </>
    );

    return typeof document !== 'undefined' ? createPortal(withNotice, document.body) : withNotice;
};
