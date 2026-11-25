/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {splitInlineThinking} from "./inlineThinking";


// What medgemma1.5:4b sent, shortened.
const MEDGEMMA = "<unused94> thought The user is asking for my visual field.\nKeep it concise.<unused95>As a large language model, I don't have eyes.";

describe("splitInlineThinking", () => {
    it("takes MedGemma's thinking out of the reply, without its markers or its \"thought\" label", () => {
        expect(splitInlineThinking(MEDGEMMA, true)).toEqual({
            thinking: "The user is asking for my visual field.\nKeep it concise.",
            reply: "As a large language model, I don't have eyes.",
        });
    });

    it("takes a DeepSeek-R1-style <think> block out too", () => {
        expect(splitInlineThinking("\n<think>\nweigh it\n</think>\n\nThe answer.", true)).toEqual({thinking: "weigh it", reply: "The answer."});
    });

    it("leaves a reply alone that doesn't open with thinking, even one naming a marker", () => {
        expect(splitInlineThinking("Use <think> tags like this.", true)).toEqual({thinking: "", reply: "Use <think> tags like this."});
        expect(splitInlineThinking("Plain answer.", false)).toEqual({thinking: "", reply: "Plain answer."});
    });

    it("while streaming, holds back what may be the start of a marker, and shows the thinking so far", () => {
        expect(splitInlineThinking("<unu", false)).toEqual({thinking: "", reply: ""});
        expect(splitInlineThinking("<unused94> thought still think", false)).toEqual({thinking: "still think", reply: ""});
        expect(splitInlineThinking("<unused94> thought done<unused95>An", false)).toEqual({thinking: "done", reply: "An"});
    });

    it("once the reply is complete, a lone start of a marker is just text", () => {
        expect(splitInlineThinking("<unu", true)).toEqual({thinking: "", reply: "<unu"});
    });

    it("once the reply is complete, thinking cut short stays thinking: a <think> block, or MedGemma's labelled thought", () => {
        expect(splitInlineThinking("<think>Let me consider... step 3 is", true)).toEqual({thinking: "Let me consider... step 3 is", reply: ""});
        expect(splitInlineThinking("<unused94> thought\nThe left lung looks", true)).toEqual({thinking: "The left lung looks", reply: ""});
    });

    it("once the reply is complete, an answer after MedGemma's marker alone that starts with \"Thought\" is the reply, not the lowercase label", () => {
        expect(splitInlineThinking("<unused94>Thought patterns in the report suggest stress.", true))
            .toEqual({thinking: "", reply: "Thought patterns in the report suggest stress."});
    });

    it("once the reply is complete, an answer after MedGemma's marker alone that starts \"thought-provoking\" is the reply: the label is a word of its own", () => {
        expect(splitInlineThinking("<unused94>thought-provoking findings in the left lung.", true))
            .toEqual({thinking: "", reply: "thought-provoking findings in the left lung."});
        expect(splitInlineThinking("<unused94> thought", true)).toEqual({thinking: "", reply: ""});
    });

    it("takes MedGemma's label right before its closing marker, an empty thought, for the label", () => {
        expect(splitInlineThinking("<unused94>thought<unused95>Haemoglobin is low.", true)).toEqual({thinking: "", reply: "Haemoglobin is low."});
    });

    it("once the reply is complete, MedGemma's marker alone, never closed, was no thinking: the text after it is the reply", () => {
        // What MedGemma sent as /medical-analysis's last step, shortened.
        const unclosed = "<unused94> ```markdown\n**xray-400.jpg: Chest X-ray**\n* **Findings:** bilateral opacities.\n```";

        expect(splitInlineThinking(unclosed, false)).toEqual({thinking: "```markdown\n**xray-400.jpg: Chest X-ray**\n* **Findings:** bilateral opacities.\n```", reply: ""});
        expect(splitInlineThinking(unclosed, true)).toEqual({thinking: "", reply: "```markdown\n**xray-400.jpg: Chest X-ray**\n* **Findings:** bilateral opacities.\n```"});
    });
});
