/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo} from 'react';
import {LineChart, toLineData} from '../../../../../LineChart';
import {ChartData} from '../../../../../nodes/ChartNode/types/input.types';


/** A chart card, as the Display Chart node draws it. A line the data doesn't name is named after the command, "/stock". */
export function ChartCard ({data, command}: {data: ChartData; command?: string}) {
    // Once per chart: new Chart.js data would have the chart redrawn (and animated) on every redraw of the reply.
    const lineData = useMemo(() => toLineData(data, command ? `/${command}` : undefined), [data, command]);

    return lineData ? <LineChart lineData={lineData} className="chat-log-chart" hideCrowdedPoints /> : null;
}
