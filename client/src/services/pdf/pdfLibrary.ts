/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFDocumentProxy} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import {base64ToBytes} from "@shared/utils";


// Large (about 2 MB with its worker), so it loads with the first PDF.
export const loadPdfjs = () => import("pdfjs-dist/legacy/build/pdf.mjs");

// Where plugins/pdfjsData.ts puts pdf.js's data files, by pdf.js's name for their address.
const DATA_FOLDERS = {
    cMapUrl: `${import.meta.env.BASE_URL}pdfjs/cmaps/`,
    standardFontDataUrl: `${import.meta.env.BASE_URL}pdfjs/standard_fonts/`,
    wasmUrl: `${import.meta.env.BASE_URL}pdfjs/wasm/`,
};

/**
 * Fetches those files for pdf.js, which makes one itself. Its own way needs Safari 18, or http addresses: the desktop
 * app's page has neither on some systems (tauri://localhost on macOS and Linux).
 */
class PdfDataFactory {
    fetch = async ({kind, filename}: {kind: keyof typeof DATA_FOLDERS; filename: string}): Promise<Uint8Array> => {
        const url = `${DATA_FOLDERS[kind]}${filename}`;
        const response = await fetch(url);

        if (!response.ok) throw new Error(`${url}: ${response.status}`);

        return new Uint8Array(await response.arrayBuffer());
    };
}

const CLOSE_LIMIT_MS = 2000;

/**
 * Opens a PDF for `read` and closes it after. pdf.js takes it apart in a worker: started here, as pdf.js would start it
 * through a blob: address on a tauri:// page, and so that a worker that can't load is an error, not an endless wait.
 */
export async function withPdfDocument<T> (base64: string, read: (document: PDFDocumentProxy) => Promise<T>): Promise<T> {
    const {getDocument, PDFWorker} = await loadPdfjs();
    const port = new Worker(workerUrl, {type: "module"});
    const stopped = new Promise<never>((_, reject) => {
        port.onerror = ({message}) => reject(new Error(`the PDF reader stopped: ${message || "it couldn't be loaded"}`));
    });
    const loading = getDocument({
        data: base64ToBytes(base64),
        worker: PDFWorker.create({port}),
        BinaryDataFactory: PdfDataFactory,
        ...DATA_FOLDERS,
    });

    try {
        return await Promise.race([loading.promise.then(read), stopped]);
    } finally {
        // pdf.js takes the PDF's fonts off the page once its worker has answered, so the worker ends after that. One that
        // stopped never answers.
        await Promise.race([loading.destroy().catch(() => undefined), new Promise(resolve => setTimeout(resolve, CLOSE_LIMIT_MS))]);
        port.terminate();
    }
}
