import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GameModal } from './GameModal';

const baseProps = {
    isOpen: true,
    onClose: vi.fn(),
    onGoHome: vi.fn(),
    gameUrl: '/games/2048_cyber.html',
    gameName: '2048 Cyber',
    gameId: '2048_cyber',
    userId: 'test-user',
    starBalance: 100,
    onSpendStars: vi.fn(async () => true),
    onRefreshBalance: vi.fn(),
    mode: 'practice' as const,
    practiceRewardStars: 10,
    onPracticeComplete: vi.fn(),
};

describe('GameModal', () => {
    let historyBackSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.clearAllMocks();
        historyBackSpy = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    });

    afterEach(() => {
        historyBackSpy.mockRestore();
    });

    it('enters immersive mode after starting practice', async () => {
        render(<GameModal {...baseProps} />);

        fireEvent.click(screen.getByRole('button', { name: /開始練習/i }));

        await waitFor(() => {
            expect(screen.getByRole('button', { name: '返回' })).toBeInTheDocument();
            expect(screen.getByRole('button', { name: '回首頁' })).toBeInTheDocument();
            expect(screen.getByRole('button', { name: '停止' })).toBeInTheDocument();
        });
    });

    it('go-home triggers onClose and onGoHome only once even if tapped repeatedly', async () => {
        render(<GameModal {...baseProps} />);

        fireEvent.click(screen.getByRole('button', { name: /開始練習/i }));

        const homeBtn = await screen.findByRole('button', { name: '回首頁' });
        fireEvent.click(homeBtn);
        fireEvent.click(homeBtn);

        window.dispatchEvent(new PopStateEvent('popstate'));

        await waitFor(() => {
            expect(baseProps.onClose).toHaveBeenCalledTimes(1);
            expect(baseProps.onGoHome).toHaveBeenCalledTimes(1);
        });
    });

    it('rapid popstate events close only once', async () => {
        render(<GameModal {...baseProps} />);

        fireEvent.click(screen.getByRole('button', { name: /開始練習/i }));
        await screen.findByRole('button', { name: '返回' });

        window.dispatchEvent(new PopStateEvent('popstate'));
        window.dispatchEvent(new PopStateEvent('popstate'));

        await waitFor(() => {
            expect(baseProps.onClose).toHaveBeenCalledTimes(1);
            expect(baseProps.onGoHome).toHaveBeenCalledTimes(0);
        });
    });
});

describe('GameModal 每天的遊戲時間上限', () => {
    const budget = (remainingSeconds: number) => ({
        limited: true,
        limitMinutes: 20,
        usedSeconds: 1200 - remainingSeconds,
        remainingSeconds,
        exhausted: remainingSeconds <= 0,
        track: vi.fn(),
    });
    const playProps = { ...baseProps, mode: 'play' as const, gameId: 'limit-test-game' };

    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('時間用完了：直接顯示休息畫面，不會扣星幣', async () => {
        render(<GameModal {...playProps} gameTime={budget(0)} />);
        expect(await screen.findByText('今天的遊戲時間用完了')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /開始遊戲/ })).not.toBeInTheDocument();
        expect(playProps.onSpendStars).not.toHaveBeenCalled();
    });

    it('剩不到 3 分鐘：開始前先提醒', () => {
        render(<GameModal {...playProps} gameTime={budget(80)} />);
        expect(screen.getByRole('note')).toHaveTextContent('今天的遊戲時間還剩 1 分 20 秒，時間到會直接結束');
    });

    it('玩到時間用完：記下玩的時間並停下來', async () => {
        const b = budget(0.4);
        render(<GameModal {...playProps} gameTime={b} />);
        fireEvent.click(screen.getByRole('button', { name: /開始遊戲/ }));
        await waitFor(() => expect(playProps.onSpendStars).toHaveBeenCalledTimes(1));
        expect(await screen.findByText('今天的遊戲時間用完了', {}, { timeout: 3000 })).toBeInTheDocument();
        expect(b.track).toHaveBeenCalled();
    });

    it('學習模式不受影響', () => {
        render(<GameModal {...baseProps} gameTime={budget(0)} />);
        expect(screen.getByRole('button', { name: /開始練習/ })).toBeInTheDocument();
    });
});
