import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FamilySetup } from './FamilySetup';

const updateUser = vi.fn();
const rpc = vi.fn();
vi.mock('../lib/supabase', () => ({
    supabase: {
        auth: { updateUser: (...args: unknown[]) => updateUser(...args) },
        rpc: (...args: unknown[]) => rpc(...args),
    },
}));

const fill = (family: string) => {
    fireEvent.change(screen.getByLabelText('家庭名稱'), { target: { value: family } });
    fireEvent.change(screen.getByLabelText('孩子怎麼稱呼你'), { target: { value: '爸爸' } });
};
const submit = () => fireEvent.submit(screen.getByRole('button', { name: /建立家庭/ }).closest('form')!);

describe('FamilySetup（Google 第一次登入）', () => {
    const onCreated = vi.fn();

    beforeEach(() => {
        onCreated.mockReset();
        updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
        rpc.mockReset().mockResolvedValue({ data: 'fam-1', error: null });
    });

    it('顯示登入的 Email', () => {
        render(<FamilySetup email="dad@gmail.com" onCreated={onCreated} onSignOut={vi.fn()} />);
        expect(screen.getByText('dad@gmail.com')).toBeInTheDocument();
    });

    it('沒勾同意就不能建立', async () => {
        render(<FamilySetup email="dad@gmail.com" onCreated={onCreated} onSignOut={vi.fn()} />);
        fill('陳家');
        submit();
        expect(await screen.findByRole('alert')).toHaveTextContent('請先閱讀並勾選同意');
        expect(rpc).not.toHaveBeenCalled();
    });

    it('記下條款同意、建立家庭，完成後通知外層', async () => {
        render(<FamilySetup email="dad@gmail.com" onCreated={onCreated} onSignOut={vi.fn()} />);
        fill('  陳家  ');
        fireEvent.click(screen.getByRole('checkbox', { name: /已閱讀並同意/ }));
        submit();
        await waitFor(() => expect(onCreated).toHaveBeenCalledWith('陳家'));
        expect(updateUser.mock.calls[0][0].data).toMatchObject({ terms_version: '2026-12', terms_accepted_at: expect.any(String) });
        expect(rpc).toHaveBeenCalledWith('create_my_family', { p_family_name: '陳家', p_parent_name: '爸爸' });
    });

    it('家庭已經建好了（例如另一個分頁）：直接進去', async () => {
        rpc.mockResolvedValue({ data: null, error: { message: 'family already exists' } });
        render(<FamilySetup email="dad@gmail.com" onCreated={onCreated} onSignOut={vi.fn()} />);
        fill('陳家');
        fireEvent.click(screen.getByRole('checkbox', { name: /已閱讀並同意/ }));
        submit();
        await waitFor(() => expect(onCreated).toHaveBeenCalledWith('陳家'));
    });

    it('登出', () => {
        const onSignOut = vi.fn();
        render(<FamilySetup email="dad@gmail.com" onCreated={onCreated} onSignOut={onSignOut} />);
        fireEvent.click(screen.getByRole('button', { name: /登出/ }));
        expect(onSignOut).toHaveBeenCalled();
    });
});
