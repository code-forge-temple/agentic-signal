/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useEffect, useLayoutEffect, useRef} from "react";


type FocusTrail = {
    /** What had focus while the dialog was open, in the order it last had it. */
    elements: Set<Element>;
    /** Those of the dialog's own, and of any dialog opened inside it, which goes with it. */
    own: WeakSet<Element>;
};

const newTrail = (elements: Element[] = []): FocusTrail => ({elements: new Set(elements), own: new WeakSet()});

function returnFocus ({elements, own}: FocusTrail, dialog: HTMLElement | null) {
    const isOwn = (element: Element) => own.has(element) || dialog?.contains(element);
    const focused = document.activeElement;

    if (focused && focused !== document.body && !isOwn(focused)) return;

    // The last one may be gone (the item of a menu the dialog was opened from) or disabled (the chat's message box
    // during a reply): then the one before it.
    for (const element of [...elements].reverse()) {
        if (isOwn(element) || !(element instanceof HTMLElement)) continue;

        element.focus({preventScroll: true});

        if (document.activeElement === element) return;
    }
}

const giveBack = (trail: RefObject<FocusTrail>, dialog: RefObject<HTMLElement | null>) => returnFocus(trail.current, dialog.current);

/**
 * Gives focus back, as the dialog closes, to what had it last outside the dialog: what opened it, or where the user
 * went on working, since the page behind an open dialog stays usable. MUI's own way (turned off with
 * `disableRestoreFocus`) always goes back to what opened it, and scrolls there: the AI Buddy's chat jumped from its
 * latest message back to the card the dialog was opened from.
 *
 * Returns the `onFocus` handler for the dialog's content: React's focus events reach it from the dialogs opened inside
 * this one too, though they aren't inside it on the page.
 */
export function useFocusReturn (open: boolean, dialogRef: RefObject<HTMLElement | null>) {
    const trailRef = useRef(newTrail());

    // A layout effect: it runs before MUI mounts the dialog's content, whose Close button takes the focus.
    useLayoutEffect(() => {
        if (!open) return;

        const trail = newTrail(document.activeElement ? [document.activeElement] : []);
        const follow = ({target}: FocusEvent) => {
            if (!(target instanceof Element)) return;

            trail.elements.delete(target);
            trail.elements.add(target);
        };

        trailRef.current = trail;
        document.addEventListener("focusin", follow);

        return () => document.removeEventListener("focusin", follow);
    }, [open]);

    // Not a layout effect: React puts focus back where it was after those clean up, undoing this.
    useEffect(() => {
        if (!open) return;

        return () => giveBack(trailRef, dialogRef);
    }, [open, dialogRef]);

    return ({target}: {target: Element}) => { trailRef.current.own.add(target); };
}
