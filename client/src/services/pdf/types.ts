/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Without imports: the docs' generator loads a node's settings schema, which needs these, outside Vite.

/** automatic: a page's text, and its picture when the text can't be all there is to it (pictureNeeds). */
export const PDF_OUTPUTS = ["automatic", "text", "images"] as const;

export type PdfOutput = typeof PDF_OUTPUTS[number];

export type PdfPage = {
    number: number;
    /** Empty when the page has none, or it wasn't asked for. */
    text: string;
    /** A base64 JPEG; left out when the page is empty, or it wasn't asked for. */
    picture?: string;
    /** The page is damaged: it isn't known what's on it. */
    isUnreadable?: boolean;
};
