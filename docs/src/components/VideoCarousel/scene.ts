/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

export type PlacedCard = {
    index: number;
    /** The card's centre, in px from the track's top left corner. */
    x: number;
    y: number;
    scale: number;
    opacity: number;
    /** How much black covers the card, 0 to 1. Unlike a lower opacity, it doesn't wash the card out on a light page. */
    shade: number;
    halfWidth: number;
};

type Scene = {
    videoCount: number;
    cardCount: number;
    /** The front card's index, with fractions while it scrolls. */
    position: number;
    frontWidth: number;
    centerX: number;
    centerY: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** The first neighbour sits `near` from the front card, each further one `next` more. */
function spread (distance: number, near: number, next: number): number {
    const away = Math.abs(distance);

    return away <= 1 ? distance * near : Math.sign(distance) * (near + (away - 1) * next);
}

/** Up on the left, down on the right, so the wires between the nodes bend as in the app. */
const rise = (distance: number) => Math.sin(clamp(distance, -2, 2) * Math.PI / 2);

/** How many cards show on each side of the front one: no video shows twice at once. */
export const reachOf = (videoCount: number) => Math.floor((videoCount - 1) / 2);

/** The cards to show, left to right. While it scrolls, one more fades in or out at each end. */
export function placeCards ({videoCount, cardCount, position, frontWidth, centerX, centerY}: Scene): PlacedCard[] {
    const reach = reachOf(videoCount);

    return Array.from({length: cardCount}, (_, index) => index)
        .filter(index => Math.abs(index - position) < reach + 1)
        .map(index => {
            const distance = index - position;
            const beside = clamp(Math.abs(distance), 0, 1);
            const scale = 1 - 0.42 * beside;

            return {
                index,
                x: centerX + spread(distance, 0.98 * frontWidth, 0.76 * frontWidth),
                y: centerY + 0.13 * frontWidth * rise(distance),
                scale,
                opacity: Math.min(1, reach + 1 - Math.abs(distance)),
                shade: 0.6 * beside,
                halfWidth: frontWidth * scale / 2,
            };
        });
}

const CORNER = 10;

/** A wire from one card's right side to the next one's left, with one rounded step, as the app draws them. */
export function wirePath (from: PlacedCard, to: PlacedCard): string {
    const start = from.x + from.halfWidth;
    const end = to.x - to.halfWidth;
    const middle = (start + end) / 2;
    const drop = to.y - from.y;
    const corner = Math.max(0, Math.min(CORNER, Math.abs(drop) / 2, (end - start) / 2));
    const down = Math.sign(drop) * corner;

    return `M${start} ${from.y}H${middle - corner}Q${middle} ${from.y} ${middle} ${from.y + down}`
        + `V${to.y - down}Q${middle} ${to.y} ${middle + corner} ${to.y}H${end}`;
}
