/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {chatModelMessages} from './modelMessages';
import {LlmService} from '../../../../../services/llm/llmService';
import {FetchModelReadsImagesResponse} from '../../../../../services/llm/types';
import {ChatAttachment, ChatEntry} from '../constants';


const host = vi.hoisted(() => ({current: 'http://localhost:11434'}));

vi.mock('../../../../../context/settingsStorage', () => ({savedOllamaHost: () => host.current}));

const IMAGE: ChatAttachment = {name: 'chart.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};
const NOTES: ChatAttachment = {name: 'notes.md', base64: btoa('# hi'), mimeType: 'text/markdown'};

// Each test asks about models of its own: the answers are kept for the whole run.
let modelCount = 0;
const newModel = () => `model-${++modelCount}`;

function ollamaSays (response: FetchModelReadsImagesResponse) {
    const fetchModelReadsImages = vi.fn<(model: string) => Promise<FetchModelReadsImagesResponse>>(async () => response);

    LlmService.getInstance().fetchModelReadsImages = fetchModelReadsImages;

    return fetchModelReadsImages;
}

beforeEach(() => {
    host.current = 'http://localhost:11434';
});

describe('chatModelMessages', () => {
    const withImage: ChatEntry[] = [{role: 'user', content: 'what is @attached-files?', attachments: [IMAGE]}];

    it('starts with the instructions, and doesn\'t ask Ollama when no image is in the chat', async () => {
        const asked = ollamaSays({success: true, readsImages: false});
        const messages = await chatModelMessages([{role: 'user', content: '@attached-files', attachments: [NOTES]}], 'system', newModel());

        expect(messages[0]).toEqual({role: 'system', content: 'system'});
        expect(messages[1].content).toContain('# hi');
        expect(asked).not.toHaveBeenCalled();
    });

    it('sends the images to a model that reads them', async () => {
        ollamaSays({success: true, readsImages: true});

        expect((await chatModelMessages(withImage, 'system', newModel()))[1].content).toContain('data:image/png;base64,');
    });

    it('leaves them out for a model that can\'t: Ollama would refuse the whole request', async () => {
        ollamaSays({success: true, readsImages: false});

        const {content} = (await chatModelMessages(withImage, 'system', newModel()))[1];

        expect(content).not.toContain('data:image');
        expect(content).toContain('[Left out: the model in use can\'t read images.]');
    });

    it('sends them when Ollama doesn\'t say: its answer then tells what\'s wrong', async () => {
        ollamaSays({success: false, error: 'unreachable'});

        expect((await chatModelMessages(withImage, 'system', newModel()))[1].content).toContain('data:image/png;base64,');
    });
});
