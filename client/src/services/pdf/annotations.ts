/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFDocumentProxy, PDFPageProxy} from "pdfjs-dist";


/** What this needs of pdf.js's annotations: form fields, and what someone put on the page with a PDF viewer's tools. */
export type PageAnnotation = {
    id: string;
    subtype?: string;
    /** Left, bottom, right, top. */
    rect?: number[];
    hasAppearance?: boolean;
    annotationFlags?: number;
    /** "Tx", "Btn", "Ch" or "Sig". */
    fieldType?: string;
    fieldName?: string;
    alternativeText?: string;
    fieldValue?: unknown;
    password?: boolean;
    /** A dropdown's or list's choices: `fieldValue` holds the export values, a viewer shows the others. */
    options?: {exportValue: string; displayValue: string}[];
    checkBox?: boolean;
    /** What a ticked checkbox stands for. */
    exportValue?: string | null;
    radioButton?: boolean;
    /** What this one of a group's radio buttons stands for; `fieldValue` is the whole group's. */
    buttonValue?: string | null;
    /** Its scripts, by the event that runs them. */
    actions?: Map<string, string[]> | null;
    textContent?: string[];
    contentsObj?: {str?: string};
    /** The layer it's on, if any. */
    oc?: unknown;
};

// An annotation's flags in the PDF format. INVISIBLE, HIDDEN and NO_VIEW each keep it off the screen.
const INVISIBLE = 1;
const HIDDEN = 2;
const PRINT = 4;
const NO_VIEW = 32;

/** All of the page's annotations, those a viewer doesn't show too: by itself pdf.js leaves out only some of them. */
export const pageAnnotations = async (page: PDFPageProxy): Promise<PageAnnotation[]> => await page.getAnnotations({intent: "any"}) as PageAnnotation[];

export const isShown = ({annotationFlags = 0}: PageAnnotation): boolean => !(annotationFlags & (INVISIBLE | HIDDEN | NO_VIEW));

function isFilledIn ({checkBox, radioButton, fieldValue, exportValue, buttonValue}: PageAnnotation): boolean {
    if (checkBox) return fieldValue === exportValue;

    return !radioButton || fieldValue === buttonValue;
}

/** What's filled in a page's form, a line each, without passwords. It isn't part of the page's text. */
export function formValues (annotations: PageAnnotation[]): string {
    return annotations.filter(annotation => !annotation.password && isFilledIn(annotation)).flatMap(({fieldName, alternativeText, fieldValue, options}) => {
        const value = [fieldValue].flat()
            .filter(part => typeof part === "string" && part.trim())
            .map(part => options?.find(({exportValue}) => exportValue === part)?.displayValue ?? part)
            .join(", ");

        return value ? [`${alternativeText || fieldName || "Field"}: ${value}`] : [];
    }).join("\n");
}

// Annotations that add nothing to what the page looks like.
const NOT_ADDED = new Set(["Link", "Popup"]);

// The script of a button that takes a photo. Others, such as Submit, have a look too, but add nothing.
const TAKES_PHOTO = "buttonImportIcon";

/** A signature or a photo in its field: pdf.js gives neither a value. An invisible signature has no size. */
function hasSignatureOrPhoto ({fieldType, hasAppearance, actions, rect: [left, bottom, right, top] = [0, 0, 0, 0]}: PageAnnotation): boolean {
    if (!hasAppearance || left >= right || bottom >= top) return false;

    return fieldType === "Sig" || [...actions?.values() ?? []].flat().some(script => script.includes(TAKES_PHOTO));
}

function isAddedTo (field: PageAnnotation): boolean {
    // A radio button's group without a value may still show one as chosen.
    return formValues([field]) !== "" || Boolean(field.radioButton && !field.fieldValue) || hasSignatureOrPhoto(field);
}

/**
 * Whether something was added to the page: a field filled in or signed, or text, a pen mark or a stamp put on it. What it
 * belongs to on the page can only be seen.
 */
export const hasAdditions = (annotations: PageAnnotation[]): boolean => annotations.some(annotation => (annotation.subtype === "Widget"
    ? isAddedTo(annotation)
    : !NOT_ADDED.has(annotation.subtype ?? "")));

/** What was typed onto the page with a viewer's text tool. It isn't part of the page's text either. */
export function typedText (annotations: PageAnnotation[]): string {
    return annotations
        .filter(({subtype}) => subtype === "FreeText")
        .map(({textContent, contentsObj}) => (textContent?.join("\n") || contentsObj?.str || "").trim())
        .filter(Boolean)
        .join("\n");
}

/** Has a page drawn for printing show the annotations a viewer shows, rather than those marked for printing. */
export function printAsShown (storage: PDFDocumentProxy["annotationStorage"], annotations: PageAnnotation[]): void {
    for (const annotation of annotations) {
        const isPrinted = Boolean((annotation.annotationFlags ?? 0) & PRINT);

        if (isPrinted !== isShown(annotation)) storage.setValue(annotation.id, {noPrint: isPrinted});
    }
}
