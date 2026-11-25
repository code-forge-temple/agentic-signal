/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {withInlineThinking} from "./streamedReply";


describe("withInlineThinking", () => {
    it("puts a blank line between the server's thinking and the thinking written into the reply", () => {
        expect(withInlineThinking({reply: "<think>Next, the range.</think>Answer", thinking: "Checking the units."}, true))
            .toEqual({reply: "Answer", thinking: "Checking the units.\n\nNext, the range."});
    });

    it("keeps either kind of thinking alone as it is, and gives none when there's none", () => {
        expect(withInlineThinking({reply: "Answer", thinking: "Checking the units."}, true)).toEqual({reply: "Answer", thinking: "Checking the units."});
        expect(withInlineThinking({reply: "<think>Next.</think>Answer", thinking: ""}, true)).toEqual({reply: "Answer", thinking: "Next."});
        expect(withInlineThinking({reply: "Answer", thinking: ""}, true)).toEqual({reply: "Answer", thinking: undefined});
    });
});
