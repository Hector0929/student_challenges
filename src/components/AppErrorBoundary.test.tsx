import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppErrorBoundary } from './AppErrorBoundary';

const reportError = vi.fn();
vi.mock('../lib/monitoring', () => ({ reportError: (...args: unknown[]) => reportError(...args) }));

const Boom = () => {
    throw new Error('壞掉了');
};

describe('AppErrorBoundary', () => {
    it('沒出錯時照常顯示內容', () => {
        render(<AppErrorBoundary><p>正常畫面</p></AppErrorBoundary>);
        expect(screen.getByText('正常畫面')).toBeInTheDocument();
    });

    it('畫面出錯：顯示可以重新整理的畫面，並回報錯誤', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        render(<AppErrorBoundary><Boom /></AppErrorBoundary>);
        expect(screen.getByRole('alert')).toHaveTextContent('糟糕，畫面出了點問題');
        expect(screen.getByRole('button', { name: '重新整理' })).toBeInTheDocument();
        expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: '壞掉了' }), { boundary: 'app' });
        spy.mockRestore();
    });
});
