/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {attachedSections, AttachedSection} from "@shared/utils";
import {pdfOfPage} from "../../../../../services/pdf/pageName";
import {validDependencies} from "./messageBuilders";
import {normalizeName, resolveName} from "./nameResolution";
import {AgentTask} from "./types";


function textsIn (input: unknown): string[] {
    if (typeof input === "string") return [input];

    return typeof input === "object" && input !== null ? Object.values(input).flatMap(textsIn) : [];
}

const withoutRepeats = (files: AttachedSection[]) =>
    files.filter((file, index) => index === files.findIndex(({name, markdown}) => name === file.name && markdown === file.markdown));

/** The files attached to the input, whichever of its texts they're in: an Async Data Aggregator puts out a list of texts. */
export const inputFiles = (input: unknown): AttachedSection[] => withoutRepeats(textsIn(input).flatMap(attachedSections));

const quoted = (files: AttachedSection[]) => files.map(({name}) => `"${name}"`).join(", ");

/** The attached files' names for the planning prompt. */
export function buildFilesDescription (files: AttachedSection[]): string {
    if (files.length === 0) return "";

    const names = new Set(files.map(({name}) => name));

    return `\n\nAttached files (use exact names when assigning to tasks):\n${[...names].map(name => `- ${name}`).join("\n")}`;
}

/** Every name the files go by: their own, and a PDF's for the pictures of its pages, though a scanned one isn't a file itself. */
const knownNames = (files: AttachedSection[]): string[] =>
    [...new Set(files.flatMap(({name}) => [name, pdfOfPage(name)]).filter((name): name is string => Boolean(name)))];

/** The files that go by a name: a PDF's text and its pages for the PDF's, both of two files with the same one. */
const filesOf = (name: string, files: AttachedSection[]) => files.filter(file => file.name === name || pdfOfPage(file.name) === name);

const withoutExtension = (name: string) => name.replace(/\.[^.]*$/, "");

/** The files of the only name that is what the planner wrote, letter for letter, its extension left out or not. */
function filesWritten (planned: string, files: AttachedSection[]): AttachedSection[] {
    const same = knownNames(files).filter(name => name === planned || withoutExtension(name) === planned);

    return same.length === 1 ? filesOf(same[0], files) : [];
}

/** The files whose name the planner's words stand for, small mistakes included, or without its extension when only one fits. */
function filesLike (planned: string, files: AttachedSection[]): AttachedSection[] {
    const names = knownNames(files);
    const match = resolveName(planned, names);

    if (match) return filesOf(match.name, files);

    // Nothing but symbols, or nothing at all, would fit a name without letters, such as ".env" without its extension.
    if (normalizeName(planned) === "") return [];

    const sameStem = names.filter(name => normalizeName(withoutExtension(name)) === normalizeName(planned));

    return sameStem.length === 1 ? filesOf(sameStem[0], files) : [];
}

/** The image with the number that `pattern` finds in the planner's words. A number two images have means neither. */
const imageNumbered = (pattern: RegExp) => (planned: string, files: AttachedSection[]): AttachedSection[] => {
    const number = pattern.exec(planned)?.[1];
    const numbered = number === undefined ? [] : files.filter(({image}) => image === Number(number));

    return numbered.length === 1 ? numbered : [];
};

// Scripts whose words, or endings, are written without a space, so a name stands right between their letters.
const UNSPACED = ["Han", "Hiragana", "Katakana", "Hangul", "Thai", "Lao", "Khmer", "Myanmar"].map(script => `\\p{Script=${script}}`).join("");

/** A PDF page in a text, where its picture's extension is often left out: "labs.pdf page 2". Undefined for any other file. */
const pageInText = ({name}: AttachedSection) => (pdfOfPage(name) === undefined ? undefined : withoutExtension(name));

/** What a text can call the files, longer names first. */
const namesInText = (files: AttachedSection[]): string[] =>
    [...new Set([...knownNames(files), ...files.map(pageInText).filter(page => page !== undefined)])].sort((a, b) => b.length - a.length);

// "labs.pdf page 2 and 3" means more pages than the one it names: then it's the PDF that's named, so with all of them.
const MORE_PAGES = "[^\\p{L}\\p{N}]*\\p{L}{0,3}[^\\p{L}\\p{N}]*\\p{N}";

/** Finds a name that isn't part of a longer word or name, in any case unless `exactCase`. What stands before it is group 1. */
function wholeName (name: string, {isPage, exactCase}: {isPage: boolean; exactCase: boolean}): RegExp {
    const literal = name.normalize("NFC").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const goesOn = `(?![${UNSPACED}])[\\p{L}\\p{N}]`;
    const notAfter = [goesOn, "[_-]", `\\.${goesOn}`, ...(isPage ? [MORE_PAGES] : [])].join("|");

    return new RegExp(`(^|[^\\p{L}\\p{N}_.-]|[${UNSPACED}])${literal}(?!${notAfter})`, exactCase ? "gu" : "giu");
}

/**
 * The files a text names. Longer names first, each taken out of the text once found: "labs.pdf page 2.jpg" doesn't name
 * "labs.pdf", nor does "ct-scan.png" name "scan.png". An accent can be a character of its own in one, as in a Mac's file
 * names, and part of the letter in the other.
 */
function filesNamedIn (text: string, files: AttachedSection[]): AttachedSection[] {
    let rest = text.normalize("NFC");
    const named: AttachedSection[] = [];
    const names = namesInText(files);

    for (const name of names) {
        const pages = files.filter(file => pageInText(file) === name);
        // "a.png" beside "A.png".
        const exactCase = names.some(other => other !== name && other.toLowerCase() === name.toLowerCase());
        const without = rest.replace(wholeName(name, {isPage: pages.length > 0, exactCase}), "$1");

        if (without !== rest) named.push(...pages, ...filesOf(name, files));

        rest = without;
    }

    return named;
}

/**
 * What a planner's entry in a task's `files` can be, the likeliest first. "Image 2" is the number in a heading before it's
 * a name, as a file can be called "image (2).png" and be Image 3; "image2", or a number with words around it, only after.
 */
const READINGS = [
    filesWritten,
    imageNumbered(/^image(?:\s+#?|#)\s*(\d+)$/i),
    filesLike,
    filesNamedIn,
    imageNumbered(/^image\s*#?\s*(\d+)(?:[^.\d]\D*)?$/i),
];

/** The files a planner's entry in a task's `files` stands for. */
function filesMeantBy (planned: string, files: AttachedSection[]): AttachedSection[] {
    const entry = planned.trim();

    if (entry === "") return [];

    for (const read of READINGS) {
        const found = read(entry, files);

        if (found.length > 0) return found;
    }

    console.warn(`[AI Orchestration] File name unresolvable, ignored: "${planned}" (attached: ${quoted(files)})`);

    return [];
}

const buildsOnOthers = (task: AgentTask, taskIndex: number) => validDependencies(task, taskIndex).length > 0;

/**
 * The files the plan gives a task. Small planners name a file only in the task's text, so a task without any gets those
 * its text names, unless it builds on other tasks: then it's about their results.
 */
function plannedFiles (task: AgentTask, taskIndex: number, files: AttachedSection[]): AttachedSection[] {
    const planned = (task.files ?? []).flatMap(name => filesMeantBy(name, files));

    return planned.length > 0 || buildsOnOthers(task, taskIndex) ? planned : filesNamedIn(task.content, files);
}

const unassigned = (assigned: AttachedSection[][], files: AttachedSection[]) =>
    files.filter(file => !assigned.some(taskFiles => taskFiles.includes(file)));

/** The plan's files for each task, with those it gave to none added to the tasks whose text names them. */
function namedFiles (tasks: AgentTask[], files: AttachedSection[]): AttachedSection[][] {
    const planned = tasks.map((task, i) => plannedFiles(task, i, files));
    const forgotten = unassigned(planned, files);

    return tasks.map((task, i) => {
        const named = filesNamedIn(task.content, files).filter(file => forgotten.includes(file));

        // In the message's order, each once.
        return files.filter(file => planned[i].includes(file) || named.includes(file));
    });
}

/**
 * Each task's files. One that's left goes to the tasks that have none and build on no other: "Describe the image" needs
 * it, though it doesn't say its name.
 */
export function assignFiles (tasks: AgentTask[], files: AttachedSection[]): AttachedSection[][] {
    if (files.length === 0) return tasks.map(() => []);

    const assigned = namedFiles(tasks, files);
    const left = unassigned(assigned, files);

    if (left.length === 0) return assigned;

    const isOpen = tasks.map((task, i) => assigned[i].length === 0 && !buildsOnOthers(task, i));

    if (!isOpen.includes(true)) console.warn(`[AI Orchestration] No task got ${quoted(left)}: only the final answer reads what the input has of it.`);

    return assigned.map((taskFiles, i) => (isOpen[i] ? left : taskFiles));
}
