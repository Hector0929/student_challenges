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

vi.mock('../../hooks/useQuests', () => ({
  useStarBalance: () => ({ data: 50 }),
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

  it('顯示四大主題世界地圖、裝備室入口，並可進入 1-1 森林巡邏小兵對戰', async () => {
    render(<SentenceHeroGame userId="child-1" />);

    expect(await screen.findByText(/小光 Lv\.1/)).toBeInTheDocument();
    expect(screen.getByText(/目前出題題庫（共 141 句）/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /常用句型 \(100\)/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /翡翠森林/ })).toBeInTheDocument();
    expect(screen.getByText(/1-1 森林巡邏小兵/)).toBeInTheDocument();
    expect(screen.getByText(/1-BOSS 森之史萊姆王/)).toBeInTheDocument();

    // 進入裝備室：未獲得的武器應隱藏，顯示未知武器提示
    fireEvent.click(screen.getByRole('button', { name: /裝備室/ }));
    expect(screen.getByText(/主角裝備室/)).toBeInTheDocument();
    expect(screen.getByText(/未知武器或碎片尚未發現/)).toBeInTheDocument();
    expect(screen.queryByText(/深淵聖劍/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /怪獸夥伴/ }));
    fireEvent.click(screen.getAllByRole('button', { name: /選擇出戰/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: /返回冒險地圖/ }));

    // 進入已解鎖的 1-1 森林巡邏小兵（3 波推進戰）
    const startButtons = screen.getAllByRole('button', { name: /挑戰 \(\+55 EXP\)/ });
    fireEvent.click(startButtons[0]);

    expect(screen.getByText('VS')).toBeInTheDocument();
    expect(screen.getByText(/WAVE 1\/3/)).toBeInTheDocument();
    expect(screen.getByText(/草原史萊姆 Lv\.2/)).toBeInTheDocument();
    expect(screen.getByText(/準備攻擊 17/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /猛攻/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /防禦反擊/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /奧義 0%/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /播放英文發音/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /提示卷軸 \(2\)/ })).toBeInTheDocument();

    // 使用提示卷軸
    fireEvent.click(screen.getByRole('button', { name: /提示卷軸 \(2\)/ }));
    expect(screen.getByRole('button', { name: /提示卷軸 \(1\)/ })).toBeInTheDocument();
  });
});
