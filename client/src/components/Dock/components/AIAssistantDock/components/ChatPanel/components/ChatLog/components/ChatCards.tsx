/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {Fragment, useMemo} from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import {CommandResults} from '../../../../../constants';
import {ChatCard, isDrawnCard} from '../../../../../cards/chatCard';
import {cardProblemNote, drawCard, readCardBlock} from '../../../../../cards/cards';


/**
 * A card the AI Buddy wrote in a block, in its place. While the reply streams in, the block may not be whole yet: a
 * placeholder. Once the reply is finished, JSON the browser can't read gets the forgiving parser; a block that still
 * holds nothing the card draws shows as code, under a note.
 */
export function CardBlock ({card, code, finished}: {card: ChatCard; code: string; finished: boolean}) {
    const data = useMemo(() => readCardBlock(card, code, {forgiving: false}), [card, code]);
    // Only when needed, and kept apart, so the card the strict parse drew isn't drawn anew as the reply finishes.
    const forgiven = useMemo(() => (data || !finished ? undefined : readCardBlock(card, code, {forgiving: true})), [data, finished, card, code]);
    const drawn = data ?? forgiven;

    if (drawn) return card.draw(drawn);

    if (!finished) {
        return (
            <p className="chat-log-card-note">
                <CircularProgress size={12} className="chat-log-inline-spinner" /> Drawing {card.name}…
            </p>
        );
    }

    return (
        <div className="chat-log-card-failed">
            <p className="chat-log-card-note">Couldn't draw this {card.name}</p>
            <pre><code>{code}</code></pre>
        </div>
    );
}

/** Under a command's reply: the cards its result holds, each drawn, or a muted line saying why it can't be. */
export function ResultCards ({results: {cards = []}}: {results: CommandResults}) {
    // The cards stay as they are once the result is in, so their place keys them.
    return (
        <div className="chat-log-result-cards">
            {cards.map((card, index) => (isDrawnCard(card)
                ? <Fragment key={index}>{drawCard(card)}</Fragment>
                : <p key={index} className="chat-log-card-note">{cardProblemNote(card)}</p>))}
        </div>
    );
}
