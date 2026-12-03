/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {
    canDock,
    DOCK_EDGE_ZONE_PX,
    DOCK_SIDE,
    dockedPosition,
    dockInsets,
    dockSideAt,
    HEADER_HEIGHT_PX,
    keepInWindow,
    maxPanelWidth,
    MIN_CANVAS_WIDTH_PX,
    MIN_PANEL_WIDTH_PX,
    PANEL_WIDTH_PX,
    panelWidthIn,
    parseDockSide,
    resizedWidth,
    resizeEdge,
} from './panelDock';


const WIDE = 1920;
const WIDTH = PANEL_WIDTH_PX;
const NARROWEST_DOCKABLE = WIDTH + MIN_CANVAS_WIDTH_PX;

describe('canDock', () => {
    it('docks only when the canvas keeps its room beside the panel', () => {
        expect(canDock(WIDE, WIDTH)).toBe(true);
        expect(canDock(NARROWEST_DOCKABLE, WIDTH)).toBe(true);
        expect(canDock(NARROWEST_DOCKABLE - 1, WIDTH)).toBe(false);
    });

    it('needs a wider window for a wider panel', () => {
        expect(canDock(NARROWEST_DOCKABLE + 200, WIDTH + 200)).toBe(true);
        expect(canDock(NARROWEST_DOCKABLE + 199, WIDTH + 200)).toBe(false);
    });
});

describe('dockSideAt', () => {
    it('docks left with the pointer at or near the left edge', () => {
        expect(dockSideAt(0, WIDE, WIDTH)).toBe(DOCK_SIDE.LEFT);
        expect(dockSideAt(DOCK_EDGE_ZONE_PX, WIDE, WIDTH)).toBe(DOCK_SIDE.LEFT);
    });

    it('docks right with the pointer at or near the right edge', () => {
        expect(dockSideAt(WIDE - 1, WIDE, WIDTH)).toBe(DOCK_SIDE.RIGHT);
        expect(dockSideAt(WIDE - DOCK_EDGE_ZONE_PX, WIDE, WIDTH)).toBe(DOCK_SIDE.RIGHT);
    });

    it('docks with the pointer past the edge: a drag can leave the window', () => {
        expect(dockSideAt(-40, WIDE, WIDTH)).toBe(DOCK_SIDE.LEFT);
        expect(dockSideAt(WIDE + 40, WIDE, WIDTH)).toBe(DOCK_SIDE.RIGHT);
    });

    it("doesn't dock just outside the zones or in the middle", () => {
        expect(dockSideAt(DOCK_EDGE_ZONE_PX + 1, WIDE, WIDTH)).toBeNull();
        expect(dockSideAt(WIDE - DOCK_EDGE_ZONE_PX - 1, WIDE, WIDTH)).toBeNull();
        expect(dockSideAt(WIDE / 2, WIDE, WIDTH)).toBeNull();
    });

    it("doesn't dock in a window too narrow for it, even at an edge", () => {
        const narrow = NARROWEST_DOCKABLE - 1;

        expect(dockSideAt(0, narrow, WIDTH)).toBeNull();
        expect(dockSideAt(narrow - 1, narrow, WIDTH)).toBeNull();
    });
});

describe('dockInsets', () => {
    it("takes the panel's width from the left when docked left", () => {
        expect(dockInsets(DOCK_SIDE.LEFT, WIDTH)).toEqual({left: WIDTH, right: 0});
    });

    it("takes the panel's width from the right when docked right", () => {
        expect(dockInsets(DOCK_SIDE.RIGHT, WIDTH)).toEqual({left: 0, right: WIDTH});
    });

    it('takes nothing when floating', () => {
        expect(dockInsets(null, WIDTH)).toEqual({left: 0, right: 0});
    });
});

describe('dockedPosition', () => {
    it('puts the panel at the top of its column', () => {
        expect(dockedPosition(DOCK_SIDE.LEFT, WIDE, WIDTH)).toEqual({x: 0, y: 0});
        expect(dockedPosition(DOCK_SIDE.RIGHT, WIDE, WIDTH)).toEqual({x: WIDE - WIDTH, y: 0});
        expect(dockedPosition(DOCK_SIDE.RIGHT, WIDE, 700)).toEqual({x: WIDE - 700, y: 0});
    });
});

describe('keepInWindow', () => {
    const size = {width: 1280, height: 800};

    it('leaves a panel that is inside the window where it is', () => {
        expect(keepInWindow({x: 100, y: 90}, size, WIDTH)).toEqual({x: 100, y: 90});
    });

    it('pulls a panel past the left or top edge back in', () => {
        expect(keepInWindow({x: -200, y: -30}, size, WIDTH)).toEqual({x: 0, y: 0});
    });

    it('pulls a panel past the right edge back in, all its width', () => {
        expect(keepInWindow({x: 1000, y: 90}, size, WIDTH)).toEqual({x: size.width - WIDTH, y: 90});
    });

    it('keeps the header above the bottom edge', () => {
        expect(keepInWindow({x: 100, y: 790}, size, WIDTH)).toEqual({x: 100, y: size.height - HEADER_HEIGHT_PX});
    });

    it("pins it to the left in a window narrower than the panel", () => {
        expect(keepInWindow({x: 50, y: 90}, {width: 400, height: 800}, WIDTH)).toEqual({x: 0, y: 90});
    });
});

describe('parseDockSide', () => {
    it('reads a stored side', () => {
        expect(parseDockSide('left')).toBe(DOCK_SIDE.LEFT);
        expect(parseDockSide('right')).toBe(DOCK_SIDE.RIGHT);
    });

    it('reads anything else as floating', () => {
        expect(parseDockSide(undefined)).toBeNull();
        expect(parseDockSide('')).toBeNull();
        expect(parseDockSide('top')).toBeNull();
    });
});

describe('maxPanelWidth', () => {
    it('leaves the canvas its room beside the panel', () => {
        expect(maxPanelWidth(WIDE)).toBe(WIDE - MIN_CANVAS_WIDTH_PX);
    });

    it('never goes under the narrowest panel', () => {
        expect(maxPanelWidth(800)).toBe(MIN_PANEL_WIDTH_PX);
    });
});

describe('panelWidthIn', () => {
    it('reads a saved width', () => {
        expect(panelWidthIn('720', WIDE)).toBe(720);
    });

    it('gives the default for nothing saved or a hand-edited value', () => {
        expect(panelWidthIn(undefined, WIDE)).toBe(PANEL_WIDTH_PX);
        expect(panelWidthIn('', WIDE)).toBe(PANEL_WIDTH_PX);
        expect(panelWidthIn('wide', WIDE)).toBe(PANEL_WIDTH_PX);
    });

    it('keeps it within the limits of this window', () => {
        expect(panelWidthIn('100', WIDE)).toBe(MIN_PANEL_WIDTH_PX);
        expect(panelWidthIn('1700', WIDE)).toBe(WIDE - MIN_CANVAS_WIDTH_PX);
        expect(panelWidthIn('900', 1300)).toBe(1300 - MIN_CANVAS_WIDTH_PX);
    });
});

describe('resizeEdge', () => {
    it('resizes by the edge away from the one docked at, and by the right one when floating', () => {
        expect(resizeEdge(DOCK_SIDE.LEFT)).toBe(DOCK_SIDE.RIGHT);
        expect(resizeEdge(DOCK_SIDE.RIGHT)).toBe(DOCK_SIDE.LEFT);
        expect(resizeEdge(null)).toBe(DOCK_SIDE.RIGHT);
    });
});

describe('resizedWidth', () => {
    const start = 700;

    it('widens the panel as its right edge moves right, and its left edge left', () => {
        expect(resizedWidth(start, 120, DOCK_SIDE.RIGHT, 1000)).toBe(start + 120);
        expect(resizedWidth(start, -120, DOCK_SIDE.LEFT, 1000)).toBe(start + 120);
    });

    it('narrows it the other way', () => {
        expect(resizedWidth(start, -60, DOCK_SIDE.RIGHT, 1000)).toBe(start - 60);
        expect(resizedWidth(start, 60, DOCK_SIDE.LEFT, 1000)).toBe(start - 60);
    });

    it('stops at the narrowest panel and at the widest allowed', () => {
        expect(resizedWidth(start, -400, DOCK_SIDE.RIGHT, 1000)).toBe(MIN_PANEL_WIDTH_PX);
        expect(resizedWidth(start, 900, DOCK_SIDE.RIGHT, 1000)).toBe(1000);
    });
});
