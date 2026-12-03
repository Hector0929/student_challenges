import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FamilyOnboarding } from './FamilyOnboarding';

const signUp = vi.fn();
vi.mock('../lib/supabase', () => ({
    supabase: { auth: { signUp: (...args: unknown[]) => signUp(...args), signInWithPassword: vi.fn(), resetPasswordForEmail: vi.fn() } },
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
