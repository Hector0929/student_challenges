import { useCallback, useState } from 'react';

/** 哪幾區是打開的，記在這台裝置上 */
export function useOpenSections(storageKey: string, allIds: readonly string[]) {
    const [open, setOpen] = useState<Set<string>>(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            const parsed: unknown = raw ? JSON.parse(raw) : [];
            return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
        } catch {
            return new Set();
        }
    });

    const update = useCallback(
        (next: Set<string>) => {
            setOpen(next);
            try {
                localStorage.setItem(storageKey, JSON.stringify([...next]));
            } catch {
                // 存不了就算了，只是下次不會記得
            }
        },
        [storageKey],
    );

    return {
        isOpen: (id: string) => open.has(id),
        toggle: (id: string) => {
            const next = new Set(open);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            update(next);
        },
        openOne: (id: string) => {
            if (!open.has(id)) update(new Set(open).add(id));
        },
        openAll: () => update(new Set(allIds)),
        closeAll: () => update(new Set()),
        allOpen: allIds.every((id) => open.has(id)),
    };
}
