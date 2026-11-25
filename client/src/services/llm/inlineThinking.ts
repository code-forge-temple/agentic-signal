/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** How a model marks thinking it writes into its reply: where it starts and ends, and a label after the start. */
type InlineThinkingFormat = {open: string; close: string; label?: RegExp};

/** Models whose Ollama template doesn't declare thinking, and so write it into the reply between markers of their own. */
const INLINE_THINKING_FORMATS: InlineThinkingFormat[] = [
    // MedGemma 1.5 (4B): "<unused94> thought …<unused95>answer". The label is a lowercase "thought" before a space, a line
    // break or the closing marker, so an answer after the marker alone ("Thought patterns…", "thought-provoking…") isn't.
    {open: "<unused94>", close: "<unused95>", label: /^\s*thought(?=\s|<unused95>|$)/},
    // DeepSeek-R1-style models.
    {open: "<think>", close: "</think>"},
];

type SplitReply = {thinking: string; reply: string};

const NOTHING_YET: SplitReply = {thinking: "", reply: ""};

// The reply so far may still turn into a marker: "<unu" while "<unused94>" streams in.
const mayBecomeMarker = (text: string) => INLINE_THINKING_FORMATS.some(({open}) => text.length < open.length && open.startsWith(text));

/**
 * The thinking after the opening marker (label dropped) and the reply after the closing one, empty until it comes.
 * A complete reply whose closing marker never came: MedGemma's marker alone, with no label after it, opens some of its
 * answers, so that's all reply. Anything else (a <think> block, MedGemma's labelled thought) is thinking cut short,
 * by the token limit say, and stays thinking.
 */
function splitAt ({open, close, label}: InlineThinkingFormat, text: string, final: boolean): SplitReply {
    const afterOpen = text.slice(open.length);
    const body = label ? afterOpen.replace(label, "") : afterOpen;
    const bareMarker = label !== undefined && !label.test(afterOpen);
    const end = body.indexOf(close);

    if (end === -1) return final && bareMarker ? {thinking: "", reply: body.trim()} : {thinking: body.trim(), reply: ""};

    return {thinking: body.slice(0, end).trim(), reply: body.slice(end + close.length).trimStart()};
}

/**
 * A reply's thinking written inline, taken out of it: the thinking (markers and label dropped) and the reply after
 * it. Only thinking that opens the reply counts: a reply that merely mentions a marker stays as it is. Run it on the
 * whole reply so far, since a marker can arrive split across streamed parts: until `final`, what may become a marker
 * is held back.
 */
export function splitInlineThinking (raw: string, final: boolean): SplitReply {
    const text = raw.trimStart();

    if (!final && mayBecomeMarker(text)) return NOTHING_YET;

    const format = INLINE_THINKING_FORMATS.find(({open}) => text.startsWith(open));

    return format ? splitAt(format, text, final) : {thinking: "", reply: raw};
}
