/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useEffect, useState} from "react";


export type BoxSize = {width: number; height: number};

/**
 * The size of `ref`'s box in whole px once it's laid out, following it as it changes (a dialog maximized); undefined
 * until then, or where nothing reports sizes (no ResizeObserver, as in tests).
 */
export function useBoxSize (ref: RefObject<HTMLElement | null>): BoxSize | undefined {
    const [size, setSize] = useState<BoxSize>();

    useEffect(() => {
        const element = ref.current;

        if (!element || typeof ResizeObserver === "undefined") return;

        const observer = new ResizeObserver(([entry]) => {
            const width = Math.round(entry.contentRect.width);
            const height = Math.round(entry.contentRect.height);

            if (width > 0 && height > 0) setSize(last => (last?.width === width && last.height === height ? last : {width, height}));
        });

        observer.observe(element);

        return () => observer.disconnect();
    }, [ref]);

    return size;
}
