/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {isOneColour} from './pagePicture';


describe('isOneColour', () => {
    it('tells an empty page from one with a single dot on it', () => {
        const pixels = new Uint8ClampedArray(400).fill(255);

        expect(isOneColour(pixels)).toBe(true);
        pixels[201] = 0;
        expect(isOneColour(pixels)).toBe(false);
    });
});
