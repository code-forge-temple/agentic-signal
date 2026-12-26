/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFPageProxy} from "pdfjs-dist";
import {layersAsShown} from "./layers";
import {hasDrawing, imageArea} from "./pageDrawing";
import {loadPdfjs} from "./pdfLibrary";


// Pixels per point: 2 is 144 dpi, where small print is still readable. A page of poster size, or a scan saved as one,
// is drawn smaller.
const SCALE = 2;
const MAX_SIDE = 2400;
const JPEG_QUALITY = 0.9;
// The share of a page its images cover from which the page needs a picture beside its text: an X-ray in a report, or
// a scan with its recognised text. A letterhead's logo stays under it.
const MIN_IMAGE_SHARE = 0.25;

/** Whether every pixel is the same: an empty page, or one whose scan couldn't be read. */
export function isOneColour (pixels: Uint8ClampedArray): boolean {
    const colours = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length / 4);

    return colours.every(colour => colour === colours[0]);
}

/**
 * What a page must have for a picture of it: nothing, something drawn besides its text (an image, a chart's lines), or
 * images that cover much of it.
 */
export type PictureNeeds = "nothing" | "drawing" | "largeImages";

async function hasWhatItNeeds (page: PDFPageProxy, needs: PictureNeeds): Promise<boolean> {
    if (needs === "nothing") return true;

    const {OPS} = await loadPdfjs();
    const operations = await page.getOperatorList();

    if (needs === "drawing") return hasDrawing(operations, OPS);

    const [left, bottom, right, top] = page.view;

    return imageArea(operations, OPS) >= MIN_IMAGE_SHARE * (right - left) * (top - bottom);
}

type Layers = Awaited<ReturnType<typeof layersAsShown>>;

async function drawPage (page: PDFPageProxy, layers: Layers): Promise<HTMLCanvasElement> {
    const {AnnotationMode} = await loadPdfjs();
    const {width, height} = page.getViewport({scale: 1});
    const viewport = page.getViewport({scale: Math.min(SCALE, MAX_SIDE / Math.max(width, height))});
    const canvas = document.createElement("canvas");

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    // "print": the other intent waits for the window to redraw, which it doesn't while it's hidden or minimized.
    // `layers` and ENABLE_STORAGE (`printAsShown`) then have the page look as it does on screen.
    await page.render({
        canvas,
        viewport,
        intent: "print",
        annotationMode: AnnotationMode.ENABLE_STORAGE,
        optionalContentConfigPromise: Promise.resolve(layers),
    }).promise;

    return canvas;
}

/** Whether an image of the page couldn't be decoded: pdf.js then leaves it out, with only a warning in the console. */
async function hasBrokenImage (page: PDFPageProxy): Promise<boolean> {
    const {OPS} = await loadPdfjs();
    const {fnArray, argsArray} = await page.getOperatorList();

    return fnArray.some((operation, index) => {
        if (operation !== OPS.paintImageXObject) return false;

        const id = (argsArray[index] as [string])[0];
        // Images used on several pages are kept for the whole PDF, under an id that starts with "g_".
        const images = id.startsWith("g_") ? page.commonObjs : page.objs;

        return images.has(id) && images.get(id) === null;
    });
}

/**
 * The page as a base64 JPEG, drawn off screen; undefined when it's empty, or lacks what the picture `needs`. Throws when it's
 * empty only because its image couldn't be decoded.
 */
export async function pagePicture (page: PDFPageProxy, needs: PictureNeeds, layers: Layers): Promise<string | undefined> {
    if (!await hasWhatItNeeds(page, needs)) return undefined;

    const canvas = await drawPage(page, layers);

    try {
        const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;

        if (!isOneColour(pixels)) return canvas.toDataURL("image/jpeg", JPEG_QUALITY).split(",")[1];

        if (await hasBrokenImage(page)) throw new Error("its scan is damaged.");

        return undefined;
    } finally {
        // About 16 MB a page, which the browser would otherwise free only at some later time.
        canvas.width = canvas.height = 0;
    }
}
