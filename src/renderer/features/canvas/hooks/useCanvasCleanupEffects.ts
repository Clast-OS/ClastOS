import { useEffect } from 'react';

export function useCanvasCleanupEffects(setCanvasContextMenu: (value: null) => void) {
    useEffect(() => {
        const handleClick = () => setCanvasContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);
}
