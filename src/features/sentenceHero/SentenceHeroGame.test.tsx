import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SentenceHeroGame } from './SentenceHeroGame';

vi.mock('../../contexts/UserContext', () => ({
  useUser: () => ({
    user: {
      id: 'child-1',
      family_id: 'fam-1',
      name: '小光',
      role: 'child',
      avatar_config: { face: 'round', hair: 'short', outfit: 'cape', faceAcc: 'glasses' },
    },
  }),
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

  it('顯示勇者營地、夥伴選擇與三段式關卡，並可進入街機對戰與使用技能', async () => {
    render(<SentenceHeroGame userId="child-1" />);

    expect(await screen.findByText(/小光 Lv\.1/)).toBeInTheDocument();
    expect(screen.getByText(/目前出題題庫（共 41 句）/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /筆記本課文 \(39\)/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /家長自訂 \(2\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Stage 1・草叢小怪雙人組/)).toBeInTheDocument();
    expect(screen.getByText(/Stage 2・圖鑑菁英雙煞/)).toBeInTheDocument();
    expect(screen.getByText(/Stage 3・魔王軍團 3 連戰/)).toBeInTheDocument();

    // 切換夥伴為火鳳雛
    fireEvent.click(screen.getByRole('button', { name: /火鳳雛/ }));

    // 進入 Stage 1 戰鬥
    const startButtons = screen.getAllByRole('button', { name: /開始挑戰/ });
    fireEvent.click(startButtons[0]);

    expect(screen.getByText('VS')).toBeInTheDocument();
    expect(screen.getByText(/1\/2 怪/)).toBeInTheDocument();
    expect(screen.getByText(/火鳳雛/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /播放英文發音/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /提示卷軸 \(2\)/ })).toBeInTheDocument();

    // 使用提示卷軸
    fireEvent.click(screen.getByRole('button', { name: /提示卷軸 \(2\)/ }));
    expect(screen.getByRole('button', { name: /提示卷軸 \(1\)/ })).toBeInTheDocument();
  });
});
