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

/** A new panel's width, and the one a double-click on its edge goes back to. */
export const PANEL_WIDTH_PX = 500;

/** The default: under about 470px, the header cuts its title off (with a long model name in the picker). */
export const MIN_PANEL_WIDTH_PX = PANEL_WIDTH_PX;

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

export const PANEL_WIDTH_KEY = "aiBuddyWidth";

const NO_INSETS: ColumnInsets = {left: 0, right: 0};

/** Null for floating, nothing stored, or anything hand-edited. */
export const parseDockSide = (raw: string | undefined): DockSide | null =>
    raw === DOCK_SIDE.LEFT || raw === DOCK_SIDE.RIGHT ? raw : null;

/** The widest the panel gets: the canvas keeps its room beside it, as beside a docked panel. */
export const maxPanelWidth = (windowWidth: number): number => Math.max(MIN_PANEL_WIDTH_PX, windowWidth - MIN_CANVAS_WIDTH_PX);

/** The panel's width in this window: the saved one (the default for none, or a hand-edited one), within the limits. */
export const panelWidthIn = (saved: string | undefined, windowWidth: number): number => {
    const width = saved ? Number(saved) : NaN;

    return Math.round(Math.min(Math.max(Number.isFinite(width) ? width : PANEL_WIDTH_PX, MIN_PANEL_WIDTH_PX), maxPanelWidth(windowWidth)));
};

/** The edge the panel is resized by: the one away from the window edge it's docked at; the right one when floating. */
export const resizeEdge = (dockedSide: DockSide | null): DockSide => (dockedSide === DOCK_SIDE.RIGHT ? DOCK_SIDE.LEFT : DOCK_SIDE.RIGHT);

/** The width a drag of the panel's `edge` by `deltaX` gives, at least the minimum and at most `maxWidth`. */
export const resizedWidth = (startWidth: number, deltaX: number, edge: DockSide, maxWidth: number): number =>
    Math.round(Math.min(Math.max(startWidth + (edge === DOCK_SIDE.RIGHT ? deltaX : -deltaX), MIN_PANEL_WIDTH_PX), maxWidth));

export const canDock = (windowWidth: number, panelWidth: number): boolean => windowWidth >= panelWidth + MIN_CANVAS_WIDTH_PX;

/** The edge a drop at `pointerX` docks at: near it, or past it (a drag can leave the window). */
export const dockSideAt = (pointerX: number, windowWidth: number, panelWidth: number): DockSide | null => {
    if (!canDock(windowWidth, panelWidth)) return null;

    if (pointerX <= DOCK_EDGE_ZONE_PX) return DOCK_SIDE.LEFT;

    if (pointerX >= windowWidth - DOCK_EDGE_ZONE_PX) return DOCK_SIDE.RIGHT;

    return null;
};

export const dockInsets = (side: DockSide | null, panelWidth: number): ColumnInsets => {
    if (side === DOCK_SIDE.LEFT) return {...NO_INSETS, left: panelWidth};

    if (side === DOCK_SIDE.RIGHT) return {...NO_INSETS, right: panelWidth};

    return NO_INSETS;
};

export const dockedPosition = (side: DockSide, windowWidth: number, panelWidth: number): Position => ({
    x: side === DOCK_SIDE.LEFT ? 0 : windowWidth - panelWidth,
    y: 0,
});

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(max, 0));

/** Keeps a floating panel's header inside the window, all its width. */
export const keepInWindow = (position: Position, windowSize: WindowSize, panelWidth: number): Position => ({
    x: clamp(position.x, windowSize.width - panelWidth),
    y: clamp(position.y, windowSize.height - HEADER_HEIGHT_PX),
});
