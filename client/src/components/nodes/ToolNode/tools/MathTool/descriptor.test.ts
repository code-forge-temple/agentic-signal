/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {expect, it, vi} from 'vitest';
import {MathToolDescriptor} from './descriptor';
import {getDefaultUserConfigValues} from '../../../../../types/tool.types';
import {computeInWorker} from './mathWorker';

vi.mock('./mathWorker', () => ({computeInWorker: vi.fn(async () => ({result: '2', latex: '2'}))}));

const handler = MathToolDescriptor.handlerFactory({});

it('computes the expression', async () => {
    await expect(handler({expression: '1 + 1'})).resolves.toEqual({result: '2', latex: '2'});
    expect(computeInWorker).toHaveBeenCalledWith('1 + 1');
});

it.each([undefined, 42, '', '  '])('turns down %j as the expression', async (expression) => {
    await expect(handler({expression})).resolves.toEqual({error: '`expression` tool parameter must be a non-empty string'});
});

it('leaves it to the model whether there is something to calculate', () => {
    expect(getDefaultUserConfigValues(MathToolDescriptor.userConfigSchema)).toEqual({requireToolUse: false});
});
