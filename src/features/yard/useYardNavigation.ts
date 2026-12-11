import { useCallback, useEffect, useRef, useState } from 'react';

export function useYardNavigation() {
    const [yardOpen, setYardOpen] = useState(false);
    const [leavingRoom, setLeavingRoom] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const enterYard = useCallback(() => {
        if (timer.current) return;
        setLeavingRoom(true);
        timer.current = setTimeout(() => {
            timer.current = null;
            setYardOpen(true);
            setLeavingRoom(false);
        }, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
    }, []);

    const returnRoom = useCallback(() => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        setLeavingRoom(false);
        setYardOpen(false);
    }, []);

    return { yardOpen, leavingRoom, enterYard, returnRoom };
}
