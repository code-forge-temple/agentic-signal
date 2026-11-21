/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

export const DOCK_SIDE = {
    LEFT: "left",
    RIGHT: "right",
} as const;

export type DockSide = typeof DOCK_SIDE[keyof typeof DOCK_SIDE];

export type Position = {x: number; y: number};

export type WindowSize = {width: number; height: number};

export type ColumnInsets = {left: number; right: number};

/** The `$panel-width` in ChatPanel.scss. */
export const PANEL_WIDTH_PX = 500;

export const DOCK_EDGE_ZONE_PX = 32;

/** What the canvas keeps beside a docked panel; in a narrower window the panel floats. */
export const MIN_CANVAS_WIDTH_PX = 600;

/** So a click on a docked panel doesn't undock it. */
export const UNDOCK_THRESHOLD_PX = 8;

/** A floating panel opens this far down, under the AI Buddy's toolbar button. */
export const OPENING_TOP_PX = 90;

/** What of a floating panel's height is kept inside the window. */
export const HEADER_HEIGHT_PX = 56;

export const DOCK_SIDE_KEY = "aiBuddyDockSide";

const NO_INSETS: ColumnInsets = {left: 0, right: 0};

/** Null for floating, nothing stored, or anything hand-edited. */
export const parseDockSide = (raw: string | undefined): DockSide | null =>
    raw === DOCK_SIDE.LEFT || raw === DOCK_SIDE.RIGHT ? raw : null;

export const canDock = (windowWidth: number): boolean => windowWidth >= PANEL_WIDTH_PX + MIN_CANVAS_WIDTH_PX;

/** The edge a drop at `pointerX` docks at: near it, or past it (a drag can leave the window). */
export const dockSideAt = (pointerX: number, windowWidth: number): DockSide | null => {
    if (!canDock(windowWidth)) return null;

    if (pointerX <= DOCK_EDGE_ZONE_PX) return DOCK_SIDE.LEFT;

    if (pointerX >= windowWidth - DOCK_EDGE_ZONE_PX) return DOCK_SIDE.RIGHT;

    return null;
};

export const dockInsets = (side: DockSide | null): ColumnInsets => {
    if (side === DOCK_SIDE.LEFT) return {...NO_INSETS, left: PANEL_WIDTH_PX};

    if (side === DOCK_SIDE.RIGHT) return {...NO_INSETS, right: PANEL_WIDTH_PX};

    return NO_INSETS;
};

export const dockedPosition = (side: DockSide, windowWidth: number): Position => ({
    x: side === DOCK_SIDE.LEFT ? 0 : windowWidth - PANEL_WIDTH_PX,
    y: 0,
});

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(max, 0));

/** Keeps a floating panel's header inside the window, all its width. */
export const keepInWindow = (position: Position, windowSize: WindowSize): Position => ({
    x: clamp(position.x, windowSize.width - PANEL_WIDTH_PX),
    y: clamp(position.y, windowSize.height - HEADER_HEIGHT_PX),
});
