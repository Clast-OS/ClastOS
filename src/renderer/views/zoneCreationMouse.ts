import type { MouseEvent as ReactMouseEvent } from 'react';

export function consumeZoneMouse(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 0) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
}
