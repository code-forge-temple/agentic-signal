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
    MIN_CANVAS_WIDTH_PX,
    PANEL_WIDTH_PX,
    parseDockSide,
} from './panelDock';


const WIDE = 1920;
const NARROWEST_DOCKABLE = PANEL_WIDTH_PX + MIN_CANVAS_WIDTH_PX;

describe('canDock', () => {
    it('docks only when the canvas keeps its room beside the panel', () => {
        expect(canDock(WIDE)).toBe(true);
        expect(canDock(NARROWEST_DOCKABLE)).toBe(true);
        expect(canDock(NARROWEST_DOCKABLE - 1)).toBe(false);
    });
});

describe('dockSideAt', () => {
    it('docks left with the pointer at or near the left edge', () => {
        expect(dockSideAt(0, WIDE)).toBe(DOCK_SIDE.LEFT);
        expect(dockSideAt(DOCK_EDGE_ZONE_PX, WIDE)).toBe(DOCK_SIDE.LEFT);
    });

    it('docks right with the pointer at or near the right edge', () => {
        expect(dockSideAt(WIDE - 1, WIDE)).toBe(DOCK_SIDE.RIGHT);
        expect(dockSideAt(WIDE - DOCK_EDGE_ZONE_PX, WIDE)).toBe(DOCK_SIDE.RIGHT);
    });

    it('docks with the pointer past the edge: a drag can leave the window', () => {
        expect(dockSideAt(-40, WIDE)).toBe(DOCK_SIDE.LEFT);
        expect(dockSideAt(WIDE + 40, WIDE)).toBe(DOCK_SIDE.RIGHT);
    });

    it("doesn't dock just outside the zones or in the middle", () => {
        expect(dockSideAt(DOCK_EDGE_ZONE_PX + 1, WIDE)).toBeNull();
        expect(dockSideAt(WIDE - DOCK_EDGE_ZONE_PX - 1, WIDE)).toBeNull();
        expect(dockSideAt(WIDE / 2, WIDE)).toBeNull();
    });

    it("doesn't dock in a window too narrow for it, even at an edge", () => {
        const narrow = NARROWEST_DOCKABLE - 1;

        expect(dockSideAt(0, narrow)).toBeNull();
        expect(dockSideAt(narrow - 1, narrow)).toBeNull();
    });
});

describe('dockInsets', () => {
    it("takes the panel's width from the left when docked left", () => {
        expect(dockInsets(DOCK_SIDE.LEFT)).toEqual({left: PANEL_WIDTH_PX, right: 0});
    });

    it("takes the panel's width from the right when docked right", () => {
        expect(dockInsets(DOCK_SIDE.RIGHT)).toEqual({left: 0, right: PANEL_WIDTH_PX});
    });

    it('takes nothing when floating', () => {
        expect(dockInsets(null)).toEqual({left: 0, right: 0});
    });
});

describe('dockedPosition', () => {
    it('puts the panel at the top of its column', () => {
        expect(dockedPosition(DOCK_SIDE.LEFT, WIDE)).toEqual({x: 0, y: 0});
        expect(dockedPosition(DOCK_SIDE.RIGHT, WIDE)).toEqual({x: WIDE - PANEL_WIDTH_PX, y: 0});
    });
});

describe('keepInWindow', () => {
    const size = {width: 1280, height: 800};

    it('leaves a panel that is inside the window where it is', () => {
        expect(keepInWindow({x: 100, y: 90}, size)).toEqual({x: 100, y: 90});
    });

    it('pulls a panel past the left or top edge back in', () => {
        expect(keepInWindow({x: -200, y: -30}, size)).toEqual({x: 0, y: 0});
    });

    it('pulls a panel past the right edge back in, all its width', () => {
        expect(keepInWindow({x: 1000, y: 90}, size)).toEqual({x: size.width - PANEL_WIDTH_PX, y: 90});
    });

    it('keeps the header above the bottom edge', () => {
        expect(keepInWindow({x: 100, y: 790}, size)).toEqual({x: 100, y: size.height - HEADER_HEIGHT_PX});
    });

    it("pins it to the left in a window narrower than the panel", () => {
        expect(keepInWindow({x: 50, y: 90}, {width: 400, height: 800})).toEqual({x: 0, y: 90});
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
