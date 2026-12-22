/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ReactElement} from "react";
import {sanitizeJsonInput} from "../../../../nodes/ToolNode/tools/utils/sanitize";
import {CardData, CardProblem, ChatCard, DrawnCard, isDrawnCard, ResultCard} from "./chatCard";
import {CHART_CARD} from "./chart/chartCardType";
import {EARTHQUAKE_CARD} from "./earthquake/earthquakeCardType";
import {FLIGHT_CARD} from "./flight/flightCardType";
import {STRUCTURE_CARD} from "./structure/structureCardType";


const CHAT_CARDS: ChatCard[] = [CHART_CARD, EARTHQUAKE_CARD, FLIGHT_CARD, STRUCTURE_CARD];

const cardFor = (type: string) => CHAT_CARDS.find(card => card.type === type.toLowerCase());

/** A part of a command's result marked as a card: {"card": "chart", "data": ...}. */
export type MarkedCard = {card: string; data: unknown};

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Whether `value` is marked as a card the chat knows. Other data with a `card` and a `data` key, such as a payment API's
 * {"card": "visa", "data": ...}, stays data.
 */
export const isMarkedCard = (value: unknown): value is MarkedCard =>
    isPlainObject(value) && typeof value.card === "string" && "data" in value && cardFor(value.card) !== undefined;

function toResultCard ({card: type, data}: MarkedCard, command: string): ResultCard {
    const read = cardFor(type)?.read(data);

    return read === undefined ? {type, problem: "unreadable"} : {type, data: read, command};
}

/**
 * The cards a command's `payload` holds, in its order: the whole result, or each element of an array (an Async Data
 * Aggregator's output), but nothing nested deeper. Only a part marked {"card": type, "data": ...} is a card.
 */
export function resultCards (payload: unknown, command: string): ResultCard[] {
    if (isMarkedCard(payload)) return [toResultCard(payload, command)];

    if (!Array.isArray(payload)) return [];

    const parts: unknown[] = payload;

    return parts.filter(isMarkedCard).map(part => toResultCard(part, command));
}

/** A marked card as the model reads it: what its card gives the model in place of the data, or as the result has it. */
export function cardForModel (marked: MarkedCard): unknown {
    const card = cardFor(marked.card);

    if (!card?.forModel) return marked;

    const data = card.read(marked.data);

    return data === undefined ? marked : {card: marked.card, data: card.forModel(data)};
}

export const drawCard = ({type, data, command}: DrawnCard): ReactElement | null => cardFor(type)?.draw(data, command) ?? null;

/** The muted line under a reply for a card of its command's result that can't be drawn. */
export const cardProblemNote = ({type}: {type: string; problem: CardProblem}): string =>
    `The result's ${cardFor(type)?.name ?? type} card couldn't be drawn: its data isn't in a form it reads.`;

/** The card a block in `language` draws: only a card the AI Buddy may write itself. */
export const blockCardFor = (language: string | undefined): ChatCard | undefined =>
    CHAT_CARDS.find(card => card.blockPrompt !== undefined && card.type === language?.toLowerCase());

const BLOCK_TYPES = CHAT_CARDS.filter(card => card.blockPrompt !== undefined).map(card => card.type);

// A fence (backticks or tildes) whose info string starts with a block card's type and no other word character after it,
// as the Markdown renderer reads a language ("chart-json" is chart). Spaces and tabs only: `\s` would run onto the next line.
const CARD_BLOCK_START = new RegExp(`^[ \\t]*(?:\`{3,}|~{3,})[ \\t]*(?:${BLOCK_TYPES.join("|")})(?!\\w).*$`, "im");

export const hasCardBlock = (content: string): boolean => CARD_BLOCK_START.test(content);

function parseJson (code: string): unknown {
    try {
        return JSON.parse(code);
    } catch {
        return undefined;
    }
}

function parseForgiving (code: string): unknown {
    try {
        return sanitizeJsonInput(code);
    } catch {
        return undefined;
    }
}

// A block's JSON as its card reads it: the data inside, when the AI Buddy copied a result's card of the block's type.
const blockData = (card: ChatCard, json: unknown) => (isMarkedCard(json) && cardFor(json.card) === card ? json.data : json);

/**
 * The data in a card block's `code`, as `card` reads it; undefined when it holds none the card draws. The forgiving
 * parser (dirty-json: trailing commas, single quotes…) is slow, about 100 ms on 15 KB, so it's only tried when asked:
 * once the reply is finished.
 */
export function readCardBlock (card: ChatCard, code: string, {forgiving}: {forgiving: boolean}): CardData | undefined {
    const json = parseJson(code) ?? (forgiving ? parseForgiving(code) : undefined);

    return json === undefined ? undefined : card.read(blockData(card, json));
}

const drawnNotes = (cards: ResultCard[]) => [...new Set(cards.filter(isDrawnCard).map(card => cardFor(card.type)?.drawnNote ?? ""))].filter(Boolean);

/**
 * Added to the AI Buddy's instructions: how it writes the cards it may write in a reply. For a command's reply,
 * `resultCards` are the result's cards: those drawn under the reply are named, so it doesn't repeat them.
 */
export function chatCardsPrompt (resultCards: ResultCard[] = []): string {
    const blocks = CHAT_CARDS.map(card => card.blockPrompt ?? "").join("");
    const notes = drawnNotes(resultCards);
    const drawn = notes.length > 0 ? `\n\n---\n\n## Under your reply\n\n${notes.map(note => `- ${note}`).join("\n")}` : "";

    return blocks + drawn;
}
