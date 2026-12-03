import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountDataPanel } from './AccountDataPanel';
import { exportFileName } from '../lib/exportFileName';

const rpc = vi.fn();
vi.mock('../lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));

describe('AccountDataPanel', () => {
    beforeEach(() => {
        rpc.mockReset();
        URL.createObjectURL = vi.fn(() => 'blob:x');
        URL.revokeObjectURL = vi.fn();
    });

    it('下載檔名用台灣日期', () => {
        expect(exportFileName(new Date('2026-12-02T17:30:00Z'))).toBe('questmon-家庭資料-2026-12-03.json');
    });

    it('下載資料：呼叫伺服器並存成 JSON 檔', async () => {
        rpc.mockResolvedValue({ data: { families: [] }, error: null });
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
        render(<AccountDataPanel familyName="陳家" onDeleted={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: '下載資料' }));
        await waitFor(() => expect(click).toHaveBeenCalled());
        expect(rpc).toHaveBeenCalledWith('export_my_family_data');
        expect(URL.createObjectURL).toHaveBeenCalled();
        click.mockRestore();
    });

    it('家長模式逾時：顯示要重新輸入 PIN', async () => {
        rpc.mockResolvedValue({ data: null, error: { message: 'parent pin required' } });
        render(<AccountDataPanel familyName="陳家" onDeleted={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: '下載資料' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('重新輸入 PIN');
    });

    it('刪除帳號：家庭名稱打對才按得下去，刪完通知外層', async () => {
        rpc.mockResolvedValue({ data: null, error: null });
        const onDeleted = vi.fn();
        render(<AccountDataPanel familyName="陳家" onDeleted={onDeleted} />);
        fireEvent.click(screen.getByRole('button', { name: '刪除帳號…' }));
        const confirm = screen.getByRole('button', { name: '永久刪除' });
        expect(confirm).toBeDisabled();
        fireEvent.change(screen.getByLabelText(/請輸入家庭名稱/), { target: { value: '陳' } });
        expect(confirm).toBeDisabled();
        fireEvent.change(screen.getByLabelText(/請輸入家庭名稱/), { target: { value: '陳家 ' } });
        expect(confirm).toBeEnabled();
        fireEvent.click(confirm);
        await waitFor(() => expect(onDeleted).toHaveBeenCalled());
        expect(rpc).toHaveBeenCalledWith('delete_my_family', { p_confirm: '陳家' });
    });

    it('刪除失敗：顯示錯誤，不通知外層', async () => {
        rpc.mockResolvedValue({ data: null, error: { message: 'confirmation does not match family name' } });
        const onDeleted = vi.fn();
        render(<AccountDataPanel familyName="陳家" onDeleted={onDeleted} />);
        fireEvent.click(screen.getByRole('button', { name: '刪除帳號…' }));
        fireEvent.change(screen.getByLabelText(/請輸入家庭名稱/), { target: { value: '陳家' } });
        fireEvent.click(screen.getByRole('button', { name: '永久刪除' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('家庭名稱不一致');
        expect(onDeleted).not.toHaveBeenCalled();
    });
});
