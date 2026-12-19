/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo, useState} from 'react';
import {LineData} from './lineData';
import {toggleLine, withHiddenLines} from './chartLines';


/** A chart whose lines its chips hide or show: the chart as drawn, the lines hidden, and how to hide or show one. */
export function useLineToggles (lineData: LineData | undefined) {
    const [hidden, setHidden] = useState<number[]>([]);
    const shown = useMemo(() => lineData && withHiddenLines(lineData, hidden), [lineData, hidden]);

    return {shown, hidden, toggle: (index: number) => setHidden(lines => toggleLine(lines, index))};
}
