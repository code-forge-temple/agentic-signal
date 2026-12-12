/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it, vi} from 'vitest';
import {ragSearchTool} from './connections';


describe('ragSearchTool', () => {
    it('is a tool named searchDocuments, required or not as asked', () => {
        expect(ragSearchTool(async () => '', true).schema.name).toBe('searchDocuments');
        expect(ragSearchTool(async () => '', true).systemUserConfigValues.requireToolUse).toBe(true);
        expect(ragSearchTool(async () => '', false).systemUserConfigValues.requireToolUse).toBe(false);
    });

    it('searches with the query alone, any file in it taken out, so the RAG node stores nothing', async () => {
        const ragHandler = vi.fn(async (query: string) => `[1] (doc-a.md)\nFOUND FOR ${query}`);

        const found: unknown = await ragSearchTool(ragHandler, true).handler({query: 'the item\n\n### File name "x.md"\n```\nFILE TEXT\n```'});

        expect(ragHandler).toHaveBeenCalledWith('the item');
        expect(found).toBe('[1] (doc-a.md)\nFOUND FOR the item');
    });

    it('answers a call without a query with an error the model can correct, without searching', async () => {
        const ragHandler = vi.fn(async () => 'never');

        expect(await ragSearchTool(ragHandler, true).handler({query: '  '})).toEqual({error: 'Give a query: what to look for, in a few words.'});
        expect(await ragSearchTool(ragHandler, true).handler({})).toEqual({error: 'Give a query: what to look for, in a few words.'});
        expect(ragHandler).not.toHaveBeenCalled();
    });

    it('says so when the search finds nothing', async () => {
        expect(await ragSearchTool(async () => '', true).handler({query: 'x'})).toBe('No passages match this query.');
    });

    it('throws the RAG node\'s failure as a RAG retrieval failure', async () => {
        const tool = ragSearchTool(async () => { throw new Error('Could not reach the Weaviate server'); }, true);

        await expect(tool.handler({query: 'x'})).rejects.toThrow('RAG retrieval failed: Could not reach the Weaviate server');
    });
});
