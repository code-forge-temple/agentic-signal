/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ComponentType, createElement, ReactElement} from "react";


/** A kind of card the chat draws, with its data's type. */
export type ChatCardType<T> = {
    /** The `card` a command's result names it by, and the language of a block the AI Buddy writes it in. */
    type: string;
    /** What the chat calls it: "Drawing chart…", "the result's chart card". */
    name: string;
    /** `data` as the card draws it; undefined when it can't draw it. */
    read: (data: unknown) => T | undefined;
    /** What the model reads in place of the card's data. Without it, the model reads the data as the result has it. */
    forModel?: (data: T) => unknown;
    /** Draws it. `command` is the command whose result holds it; none for a block the AI Buddy wrote. */
    Card: ComponentType<{data: T; command?: string}>;
    /** Told to the model when a command's result draws this card under its reply. */
    drawnNote: string;
    /** Only for a card the AI Buddy may write itself: how, as a section of its instructions. */
    blockPrompt?: string;
};

declare const CARD_DATA: unique symbol;

/** A card's data as its card read it. Its type stays hidden, so cards of every type fit one list: hand it back only to that card. */
export type CardData = {readonly [CARD_DATA]: true};

/** A kind of card with its data's type hidden. */
export type ChatCard = Omit<ChatCardType<CardData>, "Card"> & {
    draw: (data: CardData, command?: string) => ReactElement;
};

export function asChatCard<T> ({Card, read, forModel, ...card}: ChatCardType<T>): ChatCard {
    // A ChatCard is only handed back the data its own `read` gave: a T.
    const hidden = (data: T | undefined) => data as unknown as CardData | undefined;
    const typed = (data: CardData) => data as unknown as T;

    return {
        ...card,
        read: data => hidden(read(data)),
        forModel: forModel && (data => forModel(typed(data))),
        draw: (data, command) => createElement(Card, {data: typed(data), command}),
    };
}

export type CardProblem = "unreadable";

/**
 * Sent up the page by a card each time its height changes, as a 3D card's does once its file comes, with how much it
 * grew (`ScrollGrowth`): the chat follows it.
 */
export const CARD_RESIZED_EVENT = "agentic-signal:card-resized";

/** A card in a command's result that is drawn: its data as its card read it, and the command whose result holds it. */
export type DrawnCard = {type: string; data: CardData; command: string};

/** A card in a command's result: drawn under the reply, or a line there saying why it can't be. */
export type ResultCard = DrawnCard | {type: string; problem: CardProblem};

export const isDrawnCard = (card: ResultCard): card is DrawnCard => "data" in card;
