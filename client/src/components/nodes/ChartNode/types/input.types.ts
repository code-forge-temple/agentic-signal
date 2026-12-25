/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {z} from 'zod';
import {jsonSchemaOf} from '../../../../utils/jsonSchema';


// Basic point structure for x,y data
export const ChartPointSchema = z.object({
    x: z.union([z.string(), z.number()]),
    y: z.number()
});

// A line's values, one for each label. A null leaves a gap, as in Chart.js, so a line can start or end partway: past
// values in one line, a projection in another.
const LineValuesSchema = z.array(z.number().nullable());

// Dataset structure for Chart.js format
export const ChartDatasetSchema = z.object({
    label: z.string().optional(),
    data: LineValuesSchema,
    borderColor: z.string().optional(),
    backgroundColor: z.string().optional(),
    tension: z.number().optional()
});

// Chart.js format with labels and datasets
export const ChartJsFormatSchema = z.object({
    labels: z.array(z.union([z.string(), z.number()])),
    datasets: z.array(ChartDatasetSchema),
    title: z.string().optional()
});

// Simple format with labels and single data array
export const SimpleChartFormatSchema = z.object({
    labels: z.array(z.union([z.string(), z.number()])),
    data: LineValuesSchema,
    title: z.string().optional()
});

// Array of points format
export const PointArraySchema = z.array(ChartPointSchema);

// Array of numbers format
export const NumberArraySchema = z.array(z.number());

// Union of all supported chart data formats
export const ChartDataSchema = z.union([
    ChartJsFormatSchema,
    SimpleChartFormatSchema,
    PointArraySchema,
    NumberArraySchema
]);

export type ChartData = z.infer<typeof ChartDataSchema>;

export type ChartPoint = z.infer<typeof ChartPointSchema>;

export type ChartDataset = z.infer<typeof ChartDatasetSchema>;

export const CHART_INPUT_JSON_SCHEMA = JSON.stringify(jsonSchemaOf(ChartDataSchema), null, 4);