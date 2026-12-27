/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {AttachedFile, isAttachedFile} from "@shared/types.gen";
import {TRIPLE_BACKTICK} from "@shared/constants";
import {NodeEnvelope} from "../../../types/workflow";
import {pdfPageName} from "../../../services/pdf/pageName";
import {readPdf} from "../../../services/pdf/readPdf";
import {PdfOutput, PdfPage} from "../../../services/pdf/types";
import {DATA_SOURCE_TYPES, FileData} from "../DataSourceNode/types/workflow";
import {buildDataSourceEnvelope, namedOnlyFiles} from "../DataSourceNode/utils";


// How the base64 of every PDF starts: "%PDF-".
const PDF_START = "JVBERi";

const isPdf = ({name, base64, mimeType}: AttachedFile) => mimeType === "application/pdf" || /\.pdf$/i.test(name) || base64.startsWith(PDF_START);

/**
 * The PDFs among a node's tools files, each once. An Async Data Aggregator's are a list of each source's own list, and two
 * branches of one source bring the same file twice.
 */
export function attachedPdfs (toolsPayload: NodeEnvelope["toolsPayload"]): AttachedFile[] {
    const pdfs = [toolsPayload].flat(Infinity).filter(isAttachedFile).filter(isPdf);

    return pdfs.filter((pdf, index) => index === pdfs.findIndex(({name, base64}) => name === pdf.name && base64 === pdf.base64));
}

const NO_TEXT_AT_ALL = "[No readable text was found on any page: the PDF may be a scan.]";

/** What a page says in the PDF's text: its text, or why it has none; nothing when its picture says it all. */
function pageNote ({text, picture, isUnreadable}: PdfPage, output: PdfOutput): string {
    if (isUnreadable) return "[This page couldn't be read: it's damaged.]";

    if (text || picture) return text;

    return output === "text" ? "[No readable text was found on this page: it may be a scan.]" : "[This page is empty.]";
}

function documentText (pages: PdfPage[], output: PdfOutput): string {
    const hasText = pages.some(page => page.text);

    if (output === "text" && !hasText && !pages.some(page => page.isUnreadable)) return NO_TEXT_AT_ALL;

    // The pictures are all there is: a file that only says which pages are empty would pass for one more document.
    if (!hasText && pages.some(page => page.picture) && !pages.some(page => page.isUnreadable)) return "";

    return pages
        .map(page => ({number: page.number, note: pageNote(page, output)}))
        .filter(({note}) => note)
        .map(({number, note}) => (pages.length > 1 ? `Page ${number} of ${pages.length}:\n${note}` : note))
        .join("\n\n");
}

/** A PDF's pages as Data Source keeps attached files: one text file under the PDF's name, then an image for each picture. */
export function pdfAsFiles (name: string, pages: PdfPage[], output: PdfOutput): FileData[] {
    const text = documentText(pages, output);
    const pictures = pages.flatMap(({number, picture}) => {
        const pictureName = pdfPageName(name, number);

        return picture ? [{name: pictureName, content: `![${pictureName}](data:image/jpeg;base64,${picture})`, isToolsPayload: false}] : [];
    });

    return [
        ...(text ? [{name, content: `${TRIPLE_BACKTICK}\n${text}\n${TRIPLE_BACKTICK}`, isToolsPayload: false}] : []),
        ...pictures,
    ];
}

/**
 * A PDF set to go into the text comes as its name alone: there's nothing to read, and passing it on would hide that.
 * Slack Input names its PDFs in the text too, but also attaches them.
 */
function assertNoNamedOnlyPdf (payload: NodeEnvelope["payload"], pdfs: AttachedFile[]) {
    const attached = new Set(pdfs.map(pdf => pdf.name));
    // An Async Data Aggregator's payload is a list of its sources' texts.
    const texts = [payload].flat(Infinity).filter(part => typeof part === "string");
    const name = texts.flatMap(namedOnlyFiles).find(file => /\.pdf$/i.test(file) && !attached.has(file));

    if (name) throw new Error(`"${name}" came as its name only. Where it's attached, set it to "Passed to tools only", so this node gets the file.`);
}

/** The input with the pages of its PDFs added to its text. The PDFs stay among the tools files. */
export async function withPdfPages (input: NodeEnvelope, output: PdfOutput, signal: AbortSignal): Promise<NodeEnvelope> {
    const {payload, toolsPayload} = input;
    const pdfs = attachedPdfs(toolsPayload);
    const files: FileData[] = [];

    assertNoNamedOnlyPdf(payload, pdfs);

    for (const pdf of pdfs) files.push(...pdfAsFiles(pdf.name, await readPdf(pdf, output, signal), output));

    if (files.length === 0) return {payload, ...(toolsPayload !== undefined ? {toolsPayload} : {})};

    return buildDataSourceEnvelope({type: DATA_SOURCE_TYPES.MARKDOWN_AND_FILES, value: {text: "", files}}, {payload, toolsPayload});
}
