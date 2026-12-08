import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FamilyOnboarding } from './FamilyOnboarding';

const signUp = vi.fn();
const signInWithOAuth = vi.fn();
vi.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            signUp: (...args: unknown[]) => signUp(...args),
            signInWithOAuth: (...args: unknown[]) => signInWithOAuth(...args),
            signInWithPassword: vi.fn(),
            resetPasswordForEmail: vi.fn(),
        },
    },
}));

const fillRegister = () => {
    fireEvent.click(screen.getByRole('button', { name: /註冊/ }));
    fireEvent.change(screen.getByLabelText('家庭名稱'), { target: { value: '測試家' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'parent@example.test' } });
    fireEvent.change(screen.getByLabelText(/設定密碼/), { target: { value: 'secret123' } });
};

describe('FamilyOnboarding 註冊同意', () => {
    beforeEach(() => {
        signUp.mockReset().mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null });
    });

    it('沒勾同意就不能建立家庭', async () => {
        render(<FamilyOnboarding />);
        fillRegister();
        fireEvent.submit(screen.getByRole('button', { name: /建立家庭/ }).closest('form')!);
        expect(await screen.findByRole('alert')).toHaveTextContent('請先閱讀並勾選同意');
        expect(signUp).not.toHaveBeenCalled();
    });

    it('勾了同意會一起記下條款版本與時間', async () => {
        render(<FamilyOnboarding />);
        fillRegister();
        fireEvent.click(screen.getByRole('checkbox', { name: /已閱讀並同意/ }));
        fireEvent.submit(screen.getByRole('button', { name: /建立家庭/ }).closest('form')!);
        await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
        expect(signUp.mock.calls[0][0].options.data).toMatchObject({ terms_version: '2026-12', terms_accepted_at: expect.any(String) });
    });

    it('頁尾有服務條款與隱私權政策的連結', () => {
        render(<FamilyOnboarding />);
        expect(screen.getAllByRole('link', { name: '隱私權政策' })[0]).toHaveAttribute('href', '/legal/privacy.html');
        expect(screen.getAllByRole('link', { name: '服務條款' })[0]).toHaveAttribute('href', '/legal/terms.html');
    });
});

describe('FamilyOnboarding 用 Google 繼續', () => {
    const realUA = navigator.userAgent;
    const setUA = (ua: string) => Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });

    beforeEach(() => {
        signInWithOAuth.mockReset().mockResolvedValue({ data: {}, error: null });
    });
    afterEach(() => setUA(realUA));

    it('登入和註冊頁都有按鈕，按下去用 Google 登入並回到這個網站', async () => {
        render(<FamilyOnboarding />);
        fireEvent.click(screen.getByRole('button', { name: /註冊/ }));
        fireEvent.click(screen.getByRole('button', { name: '用 Google 繼續' }));
        await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledTimes(1));
        expect(signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: window.location.origin } });
    });

    it('忘記密碼頁不顯示 Google 按鈕', () => {
        render(<FamilyOnboarding />);
        fireEvent.click(screen.getByRole('button', { name: '忘記密碼？' }));
        expect(screen.queryByRole('button', { name: '用 Google 繼續' })).not.toBeInTheDocument();
    });

    it('Google 登入還沒開放時顯示中文說明', async () => {
        signInWithOAuth.mockResolvedValue({ data: {}, error: new Error('Unsupported provider: provider is not enabled') });
        render(<FamilyOnboarding />);
        fireEvent.click(screen.getByRole('button', { name: '用 Google 繼續' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Google 登入還沒開放');
    });

    it('Facebook 等 App 內建瀏覽器：按鈕不能按，提示改用瀏覽器', () => {
        setUA('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/400.0]');
        render(<FamilyOnboarding />);
        expect(screen.getByRole('button', { name: '用 Google 繼續' })).toBeDisabled();
        expect(screen.getByTestId('in-app-browser-hint')).toHaveTextContent('用瀏覽器開啟');
    });

    it('LINE 內建瀏覽器：提示會改用手機瀏覽器打開，不直接去 Google', () => {
        setUA('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/13.1.0');
        render(<FamilyOnboarding />);
        expect(screen.getByTestId('in-app-browser-hint')).toHaveTextContent('改用手機的瀏覽器');
        expect(screen.getByRole('button', { name: '用 Google 繼續' })).toBeEnabled();
    });
});
