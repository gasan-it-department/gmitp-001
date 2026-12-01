import { router } from '@inertiajs/react';
import type { MouseEvent } from 'react';

export function openRecordFromRow(event: MouseEvent<HTMLElement>, href: string) {
    const { target, currentTarget } = event;
    if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(target instanceof Element) ||
        !currentTarget.contains(target) ||
        target.closest(
            'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [role="checkbox"], [role="menuitem"], [contenteditable]',
        )
    ) {
        return;
    }

    const selection = window.getSelection();
    if (selection?.anchorNode && !selection.isCollapsed && currentTarget.contains(selection.anchorNode)) return;

    router.visit(href);
}
