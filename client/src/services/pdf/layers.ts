/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFDocumentProxy} from "pdfjs-dist";


/**
 * The PDF's layers for a page drawn for printing, each shown or not as a viewer has it: a layer can be set to be only on the
 * screen, or only on paper.
 */
export async function layersAsShown (document: PDFDocumentProxy) {
    const [onScreen, onPaper] = await Promise.all([document.getOptionalContentConfig(), document.getOptionalContentConfig({intent: "print"})]);

    for (const [id, layer] of onScreen as Iterable<[string, {visible: boolean}]>) onPaper.setVisibility(id, layer.visible, false);

    return onPaper;
}
