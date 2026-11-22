/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ChartData, ChartDataSchema} from "../../../../nodes/ChartNode/types/input.types";
import {sanitizeJsonInput} from "../../../../nodes/ToolNode/tools/utils/sanitize";
import {ResultChart} from "../constants";


/** The language of the fenced block in which the AI Buddy draws a chart. */
export const CHART_BLOCK_LANGUAGE = "chart";

// A plain list with fewer values than this isn't worth offering a chart for.
const MIN_LISTED_VALUES = 3;

// An array with more chart elements than this is a table, not an Aggregator's few outputs.
const MAX_RESULT_CHARTS = 4;

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/**
 * Whether `value` has the shape chart data could have: an object with labels, or an array starting with a number or a
 * point. Checked before zod, whose failures are slow (about 0.15 ms each), and a 4,000-row result has as many.
 */
function mayBeChart (value: unknown): boolean {
    if (!Array.isArray(value)) return isObject(value) && "labels" in value;

    const items: unknown[] = value;
    const first = items[0];

    return typeof first === "number" || (isObject(first) && "x" in first && "y" in first);
}

/** `value` as a Display Chart node reads it; undefined when the node couldn't draw it. */
function parseChart (value: unknown): ChartData | undefined {
    if (!mayBeChart(value)) return undefined;

    const parsed = ChartDataSchema.safeParse(value);

    return parsed.success ? parsed.data : undefined;
}

/** Whether a chart has nothing to draw: no values, or (in the labelled formats) no label to put them at. */
function isEmptyChart (data: ChartData): boolean {
    if (Array.isArray(data)) return data.length === 0;

    const values = "datasets" in data ? data.datasets.reduce((sum, dataset) => sum + dataset.data.length, 0) : data.data.length;

    return data.labels.length === 0 || values === 0;
}

type ResultChartPart = Omit<ResultChart, "lineLabel">;

/**
 * A part of a result as a chart. Chart.js's format and {labels, data} are built for one: drawn if they hold anything to
 * draw. A number array or a list of points may be just a list: offered, with Plot / Skip, from three values on.
 */
function toChartPart (value: unknown): ResultChartPart | undefined {
    const data = parseChart(value);

    if (!data) return undefined;

    const enough = Array.isArray(data) ? data.length >= MIN_LISTED_VALUES : !isEmptyChart(data);

    return enough ? {data, ask: Array.isArray(data)} : undefined;
}

/**
 * The elements of an array result that are charts, by index. A table has none: an array whose items are all arrays
 * (its rows, a header row included), or one with more than four charts in it.
 */
export function chartElements (parts: unknown[]): Map<number, ResultChartPart> {
    const charts = new Map<number, ResultChartPart>();

    if (parts.every(part => Array.isArray(part))) return charts;

    for (const [index, part] of parts.entries()) {
        const chart = toChartPart(part);

        if (chart) charts.set(index, chart);

        // A table: no need to look at its other rows.
        if (charts.size > MAX_RESULT_CHARTS) return new Map();
    }

    return charts;
}

function resultChartParts (payload: unknown): ResultChartPart[] {
    const whole = toChartPart(payload);

    if (whole) return [whole];

    return Array.isArray(payload) ? [...chartElements(payload).values()] : [];
}

/**
 * The charts a command's `payload` holds, in its order, as a Display Chart node would read them: the whole result,
 * or each element of an array (an Async Data Aggregator's output), but nothing nested deeper.
 */
export const resultCharts = (payload: unknown, command: string): ResultChart[] =>
    resultChartParts(payload).map(part => ({...part, lineLabel: `/${command}`}));

/** Whether a result's chart is drawn: straight away, or once the user said Plot. */
export const isChartShown = (chart: ResultChart, plot: boolean | undefined): boolean => !chart.ask || plot === true;

function parseJson (code: string): unknown {
    try {
        return JSON.parse(code);
    } catch {
        return undefined;
    }
}

function parseForgiving (code: string): unknown {
    try {
        return sanitizeJsonInput(code);
    } catch {
        return undefined;
    }
}

/**
 * The chart in a ```chart block's `code`, undefined when it holds none, or nothing to draw. The forgiving parser (dirty-json:
 * trailing commas, single quotes…) is slow, about 100 ms on 15 KB, so it's only tried when asked: once the reply is finished.
 */
export function chartFromBlock (code: string, {forgiving}: {forgiving: boolean}): ChartData | undefined {
    const json = parseJson(code) ?? (forgiving ? parseForgiving(code) : undefined);
    const chart = json === undefined ? undefined : parseChart(json);

    return chart && !isEmptyChart(chart) ? chart : undefined;
}

// A fence (backticks or tildes) whose info string starts with `chart` and no other word character after it, as the
// Markdown renderer reads a language ("chart-json" is chart). Spaces and tabs only: `\s` would run onto the next line.
const CHART_BLOCK_START = new RegExp(`^[ \\t]*(?:\`{3,}|~{3,})[ \\t]*${CHART_BLOCK_LANGUAGE}(?!\\w).*$`, "im");

export const hasChartBlock = (content: string): boolean => CHART_BLOCK_START.test(content);

/**
 * Added to the AI Buddy's instructions: how it draws a chart in a reply. For a command's reply, `resultCharts` are the
 * result's charts: those drawn straight away are named, so it doesn't draw them again.
 */
export function chatChartsPrompt (resultCharts: ResultChart[] = []): string {
    const fence = "```";
    const drawn = resultCharts.some(chart => !chart.ask)
        ? "\n- A chart of the result's data is already drawn under your reply: don't draw it again, and don't list all its values. Name the ones that matter."
        : "";

    return `

---

## Charts

You can draw a line chart in a reply: write a ${fence}${CHART_BLOCK_LANGUAGE} block holding JSON in this form, and the chat draws the chart where the block is:

${fence}${CHART_BLOCK_LANGUAGE}
{"labels": ["Mon", "Tue", "Wed"], "datasets": [{"label": "Close", "data": [230.5, 228.1, 231.9]}], "title": "TSLA"}
${fence}

- Draw one when the user asks for a chart or a plot, or when a series of numbers (prices over time, a trend) reads better as one.
- Use only numbers from the conversation: the user's messages and the results of commands. Never invent or estimate values to fill a chart.
- One label per value; one dataset per line, each with as many values as there are labels.
- This draws in the chat only: a workflow shows a chart with a Display Chart node.${drawn}`;
}
