/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFPageProxy} from "pdfjs-dist";


type Operations = Pick<Awaited<ReturnType<PDFPageProxy["getOperatorList"]>>, "fnArray" | "argsArray">;

/** pdf.js's numbers for its drawing steps. */
export type OperationCodes = typeof import("pdfjs-dist")["OPS"];

/** How many times larger a transformation [a, b, c, d, …] makes an area. */
const scaleOf = ([a, b, c, d]: ArrayLike<number> & Iterable<number>) => Math.abs(a * d - b * c);
const sumOf = (areas: number[]) => areas.reduce((sum, area) => sum + area, 0);

/**
 * The area each drawing step's images cover, before the transformations around it: an image fills a square of 1 by 1.
 * pdf.js puts many small images into one step. A fax-style scan is a mask: one colour through a pattern of dots.
 */
const imageAreas = (OPS: OperationCodes) => new Map<number, (args: any) => number>([
    [OPS.paintImageXObject, () => 1],
    [OPS.paintInlineImageXObject, () => 1],
    [OPS.paintImageMaskXObject, () => 1],
    [OPS.paintSolidColorImageMask, () => 1],
    [OPS.paintImageMaskXObjectGroup, ([images]) => sumOf(images.map(({transform}: {transform: number[]}) => scaleOf(transform)))],
    [OPS.paintInlineImageXObjectGroup, ([, map]) => sumOf(map.map(({transform}: {transform: number[]}) => scaleOf(transform)))],
    [OPS.paintImageXObjectRepeat, ([, scaleX, scaleY, positions]) => Math.abs(scaleX * scaleY) * positions.length / 2],
    [OPS.paintImageMaskXObjectRepeat, ([, a, b, c, d, positions]) => scaleOf([a, b, c, d]) * positions.length / 2],
]);

/**
 * The transformations a step starts a part of the page with, up to one of `partEnds`. A group has its form's matrix too, but
 * pdf.js applies only the form's, which comes right after.
 */
const partStarts = (OPS: OperationCodes) => new Map<number, (args: any) => (number[] | null | undefined)[]>([
    [OPS.save, () => []],
    [OPS.beginGroup, () => []],
    [OPS.paintFormXObjectBegin, ([matrix]) => [matrix]],
    [OPS.beginAnnotation, ([, , transform, matrix]) => [transform, matrix]],
]);
const partEnds = (OPS: OperationCodes) => new Set<number>([OPS.restore, OPS.endGroup, OPS.paintFormXObjectEnd, OPS.endAnnotation]);

/** Whether the step sets a pattern with an image in it as the fill: `args` are its kind, its colour and its own drawing steps. */
const setsImageFill = (operation: number, args: unknown, OPS: OperationCodes): boolean =>
    operation === OPS.setFillColorN && Array.isArray(args) && args[0] === "TilingPattern" && imageArea(args[2] as Operations, OPS) > 0;

/**
 * The area the page's images cover, in the page's own units, added up: a scanner may save a page as many strips. Infinite when
 * an image fills shapes as a pattern, as their size isn't worked out.
 */
export function imageArea ({fnArray, argsArray}: Operations, OPS: OperationCodes): number {
    const [areas, starts, ends] = [imageAreas(OPS), partStarts(OPS), partEnds(OPS)];
    const outer: number[] = [];
    let scale = 1;
    let total = 0;

    fnArray.forEach((operation, index) => {
        const args = argsArray[index] as unknown;
        const started = starts.get(operation)?.(args);

        if (started) {
            outer.push(scale);
            // An annotation starts from the page's own units, whatever scale the page's content left behind.
            scale = started.reduce((product, matrix) => product * (matrix ? scaleOf(matrix) : 1), operation === OPS.beginAnnotation ? 1 : scale);
        } else if (ends.has(operation)) {
            scale = outer.pop() ?? 1;
        } else if (operation === OPS.transform) {
            scale *= scaleOf(args as number[]);
        } else {
            total += setsImageFill(operation, args, OPS) ? Infinity : scale * (areas.get(operation)?.(args) ?? 0);
        }
    });

    return total;
}

/** Whether the page draws anything besides text: an image, or a line or shape, such as a chart's. */
export function hasDrawing ({fnArray, argsArray}: Operations, OPS: OperationCodes): boolean {
    const areas = imageAreas(OPS);

    // A path's first argument is what's done with it: one that only clips draws nothing.
    return fnArray.some((operation, index) => areas.has(operation)
        || operation === OPS.shadingFill
        || (operation === OPS.constructPath && argsArray[index]?.[0] !== OPS.endPath));
}
