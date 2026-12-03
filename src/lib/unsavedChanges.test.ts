import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmLeaveUnsaved, setUnsavedGuard } from './unsavedChanges';

describe('confirmLeaveUnsaved', () => {
    afterEach(() => {
        setUnsavedGuard(null);
        vi.restoreAllMocks();
    });

    it('lets you leave without asking when nothing is unsaved', () => {
        const confirmSpy = vi.spyOn(window, 'confirm');
        expect(confirmLeaveUnsaved()).toBe(true);
        setUnsavedGuard(() => false);
        expect(confirmLeaveUnsaved()).toBe(true);
        expect(confirmSpy).not.toHaveBeenCalled();
    });

    it('asks when there are unsaved changes and respects the answer', () => {
        setUnsavedGuard(() => true);
        vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
        expect(confirmLeaveUnsaved()).toBe(false);
        expect(confirmLeaveUnsaved()).toBe(true);
    });
});
