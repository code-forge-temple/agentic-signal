/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ChartData, ChartDataSchema} from "../../../../../nodes/ChartNode/types/input.types";
import {asChatCard} from "../chatCard";
import {ChartCard} from "./ChartCard";


// A null in a line is a gap, not a value to draw.
const valueCount = (values: (number | null)[]) => values.filter(value => value !== null).length;

/** Whether a chart has nothing to draw: no values, or (in the labelled formats) no label to put them at. */
function isEmptyChart (data: ChartData): boolean {
    if (Array.isArray(data)) return data.length === 0;

    const values = "datasets" in data ? data.datasets.reduce((sum, dataset) => sum + valueCount(dataset.data), 0) : valueCount(data.data);

    return data.labels.length === 0 || values === 0;
}

/** `data` as a Display Chart node reads it; undefined when the node couldn't draw it, or it holds nothing to draw. */
function readChart (data: unknown): ChartData | undefined {
    const parsed = ChartDataSchema.safeParse(data);

    return parsed.success && !isEmptyChart(parsed.data) ? parsed.data : undefined;
}

const fence = "```";

/* eslint-disable max-len */
const CHART_BLOCK_PROMPT = `

---

## Charts

You can draw a line chart in a reply: write a ${fence}chart block holding JSON in this form, and the chat draws the chart where the block is:

${fence}chart
{"labels": ["Mon", "Tue", "Wed"], "datasets": [{"label": "Close", "data": [230.5, 228.1, 231.9]}], "title": "TSLA"}
${fence}

- Draw one when the user asks for a chart or a plot, or when a series of numbers (prices over time, a trend) reads better as one.
- Use only numbers from the conversation: the user's messages and the results of commands. Never invent or estimate values to fill a chart.
- One label per value; one dataset per line, each with as many values as there are labels.
- This draws in the chat only. In a reply, always draw with a ${fence}chart block, never with {"card": "chart", "data": ...}: that form is only what a command's workflow returns from its Workflow Output to have the chat draw a chart. A workflow shows a chart on the canvas with a Display Chart node.`;
/* eslint-enable max-len */

/**
 * Line charts, in the formats a Display Chart node reads: from a command's result marked {"card": "chart"}, or where
 * the AI Buddy writes a ```chart block. The model reads a result's chart as it is, so it can answer about its values.
 */
export const CHART_CARD = asChatCard<ChartData>({
    type: "chart",
    name: "chart",
    read: readChart,
    Card: ChartCard,
    drawnNote: "A chart of the result's data is already drawn under your reply: don't draw it again, and don't list all its values. Name the ones that matter.",
    blockPrompt: CHART_BLOCK_PROMPT,
});
