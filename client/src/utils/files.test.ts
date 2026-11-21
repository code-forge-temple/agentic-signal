/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {readFileBytes} from "./files";


describe("readFileBytes", () => {
    it("gives the name, the bytes as base64 and the type", async () => {
        const file = new File(["héllo"], "note.txt", {type: "text/plain"});

        expect(await readFileBytes(file)).toEqual({name: "note.txt", base64: btoa("hÃ©llo"), mimeType: "text/plain"});
    });

    it("reads any file, and leaves the type out when the browser doesn't know it", async () => {
        expect(await readFileBytes(new File([new Uint8Array([0, 255])], "setup.unknown"))).toEqual({name: "setup.unknown", base64: btoa("\u0000ÿ"), mimeType: undefined});
    });
});
