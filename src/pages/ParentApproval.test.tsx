import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ParentApproval } from './ParentApproval';

const approveOne = vi.fn();
const rejectOne = vi.fn();
const approveMany = vi.fn();
const rejectMany = vi.fn();

const mutation = (fn: ReturnType<typeof vi.fn>) => ({ mutateAsync: fn, isPending: false });

const logs = [
    { id: 'l1', user_id: 'kid-a', status: 'completed', completed_at: null, quest: { title: '刷牙', reward_points: 2 }, profile: { name: '小明' } },
    { id: 'l2', user_id: 'kid-a', status: 'completed', completed_at: null, quest: { title: '整理書包', reward_points: 3 }, profile: { name: '小明' } },
    { id: 'l3', user_id: 'kid-b', status: 'completed', completed_at: null, quest: { title: '練琴', reward_points: 5 }, profile: { name: '小華' } },
];

vi.mock('../hooks/useQuests', () => ({
    useDailyLogs: () => ({ data: logs, isLoading: false }),
    usePendingQuests: () => ({ data: [], isLoading: false }),
    useApproveQuest: () => mutation(approveOne),
    useRejectQuest: () => mutation(rejectOne),
    useApproveQuests: () => mutation(approveMany),
    useRejectQuests: () => mutation(rejectMany),
    useUpdateQuest: () => mutation(vi.fn()),
    useDeleteQuest: () => mutation(vi.fn()),
}));

vi.mock('../hooks/useExchangeRequests', () => ({
    usePendingExchangeRequests: () => ({ data: [], isLoading: false }),
    useApproveExchangeRequest: () => mutation(vi.fn()),
    useRejectExchangeRequest: () => mutation(vi.fn()),
}));

vi.mock('../features/avatar/ProfileAvatar', () => ({ ProfileAvatar: () => null }));

describe('ParentApproval batch actions', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        approveMany.mockResolvedValue([]);
        rejectMany.mockResolvedValue([]);
    });

    it('batch buttons are disabled until something is selected', () => {
        render(<ParentApproval />);
        expect(screen.getByRole('button', { name: /批次通過/ })).toBeDisabled();
        expect(screen.getByRole('button', { name: /批次拒絕/ })).toBeDisabled();
        expect(screen.getByText('已選 0 / 3')).toBeInTheDocument();
    });

    it('select all then batch approve sends every visible log once', async () => {
        render(<ParentApproval />);
        fireEvent.click(screen.getByRole('checkbox', { name: '全選' }));
        expect(screen.getByText('已選 3 / 3')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: '✓ 批次通過 (3)' }));
        await waitFor(() => expect(approveMany).toHaveBeenCalledWith(['l1', 'l2', 'l3']));
        await waitFor(() => expect(screen.getByText('已選 0 / 3')).toBeInTheDocument());
        expect(approveOne).not.toHaveBeenCalled();
    });

    it('filtering by child limits select-all to that child', async () => {
        render(<ParentApproval />);
        fireEvent.click(within(screen.getByRole('group', { name: '依孩子篩選' })).getByRole('button', { name: '小明 (2)' }));
        expect(screen.queryByText('練琴')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('checkbox', { name: '全選' }));
        fireEvent.click(screen.getByRole('button', { name: '✓ 批次通過 (2)' }));
        await waitFor(() => expect(approveMany).toHaveBeenCalledWith(['l1', 'l2']));
    });

    it('batch reject asks for confirmation and only sends picked logs', async () => {
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
        render(<ParentApproval />);
        fireEvent.click(screen.getByRole('checkbox', { name: '選取 小華 的「練琴」' }));
        fireEvent.click(screen.getByRole('button', { name: '✗ 批次拒絕 (1)' }));

        expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('1 個任務'));
        await waitFor(() => expect(rejectMany).toHaveBeenCalledWith(['l3']));
        confirmSpy.mockRestore();
    });

    it('cancelling the reject confirmation does nothing', () => {
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
        render(<ParentApproval />);
        fireEvent.click(screen.getByRole('checkbox', { name: '全選' }));
        fireEvent.click(screen.getByRole('button', { name: '✗ 批次拒絕 (3)' }));
        expect(rejectMany).not.toHaveBeenCalled();
        confirmSpy.mockRestore();
    });
});
