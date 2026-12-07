import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SentenceHeroGame } from './SentenceHeroGame';

vi.mock('../../contexts/UserContext', () => ({
  useUser: () => ({ user: { id: 'child-1', family_id: 'fam-1', name: '小光', role: 'child' } }),
}));

vi.mock('../../hooks/useCustomSentences', () => ({
  useCustomSentences: () => ({
    data: [
      { id: 'c1', en: 'The happy dog runs in the park.', zh: '快樂的狗在公園裡跑步。' },
      { id: 'c2', en: 'My teacher reads a yellow book.', zh: '我的老師正在讀一本黃色的書。' },
    ],
  }),
}));

vi.mock('../../hooks/useGameSaveBridge', () => ({
  loadGameData: vi.fn().mockResolvedValue({ ok: true, data: null }),
  saveGameData: vi.fn().mockResolvedValue(true),
}));

vi.mock('../englishHarbour/speech', () => ({
  speak: vi.fn(),
  unlockSpeech: vi.fn(),
}));

describe('SentenceHeroGame UI 整合測試', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('顯示勇者營地、自訂例句數量與三段式關卡，並可進入 Stage 1 戰鬥與使用技能', async () => {
    render(<SentenceHeroGame userId="child-1" />);

    expect(await screen.findByText(/英文例句勇者 Lv\.1/)).toBeInTheDocument();
    expect(screen.getByText(/家長自訂每週例句（2 句）/)).toBeInTheDocument();
    expect(screen.getByText(/Stage 1・字彙史萊姆/)).toBeInTheDocument();
    expect(screen.getByText(/Stage 2・句型騎士/)).toBeInTheDocument();
    expect(screen.getByText(/Stage 3・週考暗黑龍王/)).toBeInTheDocument();

    // 進入 Stage 1 戰鬥
    const startButtons = screen.getAllByRole('button', { name: /開始挑戰/ });
    fireEvent.click(startButtons[0]);

    expect(screen.getByText(/字彙史萊姆/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /提示卷軸 \(2\)/ })).toBeInTheDocument();

    // 使用提示卷軸
    fireEvent.click(screen.getByRole('button', { name: /提示卷軸 \(2\)/ }));
    expect(screen.getByRole('button', { name: /提示卷軸 \(1\)/ })).toBeInTheDocument();
  });
});
