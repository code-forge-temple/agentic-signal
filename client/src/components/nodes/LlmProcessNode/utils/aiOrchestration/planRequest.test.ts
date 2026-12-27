/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from 'vitest';
import {planningRequest} from './planRequest';
import {OrchestrationParams} from './types';


const FILES = [{name: 'scan.png', image: 1, markdown: 'x'}];
const TOOLS = [{schema: {name: 'getTime', description: 'The time'}, systemUserConfigValues: {}, handler: async () => 'now'}] as unknown as OrchestrationParams['tools'];
const request = (params: Partial<OrchestrationParams> = {}, files: typeof FILES = []) => planningRequest({input: 'Do it.', model: 'planner', maxToolRetries: 3, ...params}, files);

describe('planningRequest', () => {
    it('speaks of files only when the input has some, and then requires a list of them for each task', () => {
        expect(request().sent).not.toMatch(/file/);
        expect(JSON.stringify(request().schema)).not.toContain('files');
        expect(request({}, FILES).sent).toContain('Attached files (use exact names when assigning to tasks):\n- scan.png\n\nInput:\nDo it.');
        expect(request({}, FILES).schema).toHaveProperty('properties.tasks.items.required', ['content', 'files']);
    });

    it('says who does the tasks only when it\'s another model', () => {
        expect(request({subagent: {model: 'planner', think: true}}).sent).toBe(request().sent);
        expect(request({subagent: {model: 'reader:1b'}}).sent).toContain('The tasks are done by another model, reader:1b.');
    });

    it('keeps the tools out of what the final answer reads, which can\'t call them', () => {
        expect(request({tools: TOOLS}).sent).toContain('getTime');
        expect(request({tools: TOOLS}).kept).toBe(request().kept);
    });
});
