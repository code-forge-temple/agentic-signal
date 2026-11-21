/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {useLatestValue} from './useLatestValue';


type Position = {
    x: number;
    y: number;
};

type UseDraggableProps = {
    initialPosition?: Position;
    cancelSelector?: string;
    /** How far the pointer moves before the element follows it; 0, the default, moves it from the first pixel. */
    threshold?: number;
    onDragMove?: (pointer: Position) => void;
    /** Called only for a drag that moved. It may return another place for the element to settle at. */
    onDragEnd?: (pointer: Position, position: Position) => Position | void;
};

type Drag = {
    /** The pointer's place in the element, kept as it moves. */
    offset: Position;
    start: Position;
    moved: boolean;
};

const pointerOf = (e: MouseEvent | React.MouseEvent): Position => ({x: e.clientX, y: e.clientY});

/**
 * Drags a `position: fixed` element by writing its left and top straight to the DOM while the pointer moves (no
 * render per move); `position` follows on each drop and `moveTo`.
 */
export const useDraggable = ({initialPosition = {x: 0, y: 0}, ...options}: UseDraggableProps = {}) => {
    const elementRef = useRef<HTMLDivElement | null>(null);
    const positionRef = useRef(initialPosition);
    const dragRef = useRef<Drag | null>(null);
    const optionsRef = useLatestValue(options);
    const [position, setPosition] = useState(initialPosition);

    const place = useCallback((next: Position) => {
        positionRef.current = next;

        if (!elementRef.current) return;

        elementRef.current.style.left = `${next.x}px`;
        elementRef.current.style.top = `${next.y}px`;
    }, []);

    const moveTo = useCallback((next: Position) => {
        place(next);
        setPosition(next);
    }, [place]);

    /** Whether a drag is moving the element now: a press that hasn't passed the threshold isn't one. */
    const isDragging = useCallback(() => !!dragRef.current?.moved, []);

    const onMouseDown = useCallback((e: React.MouseEvent) => {
        const {cancelSelector} = optionsRef.current;
        const target = e.target as HTMLElement | null;

        if (cancelSelector && target?.closest(cancelSelector)) {
            return;
        }

        e.preventDefault();

        const pointer = pointerOf(e);

        dragRef.current = {
            offset: {x: pointer.x - positionRef.current.x, y: pointer.y - positionRef.current.y},
            start: pointer,
            moved: false,
        };
    }, [optionsRef]);

    // Before the first paint: a fixed element without left and top would show where it sits in the page's flow.
    useLayoutEffect(() => {
        place(positionRef.current);
    }, [place]);

    useEffect(() => {
        const onMouseMove = (e: MouseEvent) => {
            const drag = dragRef.current;
            const pointer = pointerOf(e);

            if (!drag) return;

            const distance = Math.hypot(pointer.x - drag.start.x, pointer.y - drag.start.y);

            if (!drag.moved && distance < (optionsRef.current.threshold ?? 0)) return;

            drag.moved = true;
            place({x: pointer.x - drag.offset.x, y: pointer.y - drag.offset.y});
            optionsRef.current.onDragMove?.(pointer);
        };

        const onMouseUp = (e: MouseEvent) => {
            const drag = dragRef.current;

            dragRef.current = null;

            if (!drag?.moved) return;

            const settled = optionsRef.current.onDragEnd?.(pointerOf(e), positionRef.current);

            moveTo(settled ?? positionRef.current);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);

        return () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
    }, [optionsRef, place, moveTo]);

    return {
        ref: elementRef,
        position,
        onMouseDown,
        moveTo,
        isDragging,
    };
};
