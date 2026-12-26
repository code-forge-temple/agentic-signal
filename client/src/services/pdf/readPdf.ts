/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFDocumentProxy} from "pdfjs-dist";
import {errorMessage} from "@shared/utils";
import {hasAdditions, isShown, PageAnnotation, pageAnnotations, printAsShown} from "./annotations";
import {layersAsShown} from "./layers";
import {pagePicture, PictureNeeds} from "./pagePicture";
import {pageText} from "./pageText";
import {withPdfDocument} from "./pdfLibrary";
import {PdfOutput, PdfPage} from "./types";


// A page with less text than this may be a chart with its page number, or a scan with the scanner app's stamp.
const LITTLE_TEXT = 40;

function pictureNeeds (text: string, annotations: PageAnnotation[]): PictureNeeds {
    if (!text || hasAdditions(annotations)) return "nothing";

    return text.length < LITTLE_TEXT ? "drawing" : "largeImages";
}

async function readPage (document: PDFDocumentProxy, number: number, output: PdfOutput): Promise<PdfPage> {
    const page = await document.getPage(number);
    const annotations = await pageAnnotations(page);
    const layers = await layersAsShown(document);
    const shown = annotations.filter(annotation => isShown(annotation) && (!annotation.oc || layers.isVisible(annotation.oc)));

    printAsShown(document.annotationStorage, annotations);

    const text = output === "images" ? "" : await pageText(page, shown);
    const picture = output === "text" ? undefined : await pagePicture(page, pictureNeeds(text, shown), layers);

    page.cleanup();

    return {number, text, ...(picture ? {picture} : {})};
}

function pdfErrorMessage (name: string, error: unknown): string {
    if (error instanceof Error && error.name === "PasswordException") {
        return `"${name}" is protected with a password. Attach a copy without one.`;
    }

    return `"${name}" couldn't be read: ${errorMessage(error)}`;
}

/**
 * A PDF's pages, one after another, as each picture takes megabytes while it's drawn. Throws an error naming the file
 * when it can't be read, or none of its pages can, and the signal's reason when it's stopped.
 */
export async function readPdf ({name, base64}: {name: string; base64: string}, output: PdfOutput, signal: AbortSignal): Promise<PdfPage[]> {
    const readPages = async (document: PDFDocumentProxy) => {
        const pages: PdfPage[] = [];
        let problem: unknown;

        for (let number = 1; number <= document.numPages; number++) {
            signal.throwIfAborted();
            pages.push(await readPage(document, number, output).catch((error: unknown) => {
                problem = error;

                return {number, text: "", isUnreadable: true};
            }));
        }

        if (pages.every(page => page.isUnreadable)) throw problem;

        return pages;
    };

    try {
        return await withPdfDocument(base64, readPages);
    } catch (error) {
        throw signal.aborted ? error : new Error(pdfErrorMessage(name, error));
    }
}
