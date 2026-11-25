/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {arrayBufferToBase64} from "@shared/utils";


/**
 * A file the user picked, pasted or dropped (any type: `fileKind` decides how it's carried): its name, its bytes as
 * base64, and its type when the browser knows it.
 */
export async function readFileBytes (file: File): Promise<{name: string; base64: string; mimeType: string | undefined}> {
    return {name: file.name, base64: arrayBufferToBase64(await file.arrayBuffer()), mimeType: file.type || undefined};
}

/**
 * Each file read with `readFileBytes`, in order, and the names of those that couldn't be read (locked, or gone from
 * the disk since they were picked): one failure doesn't lose the others.
 */
export async function readEachFile (files: File[]): Promise<{read: Awaited<ReturnType<typeof readFileBytes>>[]; failed: string[]}> {
    const results = await Promise.allSettled(files.map(readFileBytes));

    return {
        read: results.flatMap(result => (result.status === "fulfilled" ? [result.value] : [])),
        failed: files.filter((_, index) => results[index].status === "rejected").map(file => file.name),
    };
}

/** What the user is told about the files `readEachFile` couldn't read. */
export const unreadFilesMessage = (names: string[]): string => `Couldn't read ${names.map(name => `"${name}"`).join(", ")}.`;
