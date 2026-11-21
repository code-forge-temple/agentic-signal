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
