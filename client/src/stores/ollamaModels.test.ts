/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {modelCallsTools, modelNames, modelReadsImages, refreshOllamaModels, useOllamaModels} from './ollamaModels';
import {LlmService} from '../services/llm/llmService';
import {FetchModelCallsToolsResponse, FetchModelReadsImagesResponse, ModelInfo} from '../services/llm/types';


const host = vi.hoisted(() => ({current: 'http://localhost:11434'}));

vi.mock('../context/settingsStorage', () => ({savedOllamaHost: () => host.current}));

// Each test asks about models of its own: the answers are kept for the whole run.
let modelCount = 0;
const newModel = () => `model-${++modelCount}`;

function ollamaSays (response: FetchModelReadsImagesResponse) {
    const fetchModelReadsImages = vi.fn<(model: string) => Promise<FetchModelReadsImagesResponse>>(async () => response);

    LlmService.getInstance().fetchModelReadsImages = fetchModelReadsImages;

    return fetchModelReadsImages;
}

const ollamaLists = (models: ModelInfo[]) => {
    LlmService.getInstance().fetchModels = async () => ({success: true, models});
};

// The vision correction runs after the list is set: this lets it finish.
const settled = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
    LlmService.reloadInstance();
    host.current = 'http://localhost:11434';
    useOllamaModels.setState({models: [], modelDetails: [], reachable: false, isFetching: false});
});

describe('modelReadsImages', () => {
    it('asks Ollama once per model, then remembers', async () => {
        const asked = ollamaSays({success: true, readsImages: false});
        const model = newModel();

        expect(await modelReadsImages(model)).toBe(false);
        expect(await modelReadsImages(model)).toBe(false);
        expect(asked).toHaveBeenCalledTimes(1);
    });

    it('asks again for the same model on another host', async () => {
        const asked = ollamaSays({success: true, readsImages: true});
        const model = newModel();

        await modelReadsImages(model);
        host.current = 'http://192.168.0.11:11434';
        await modelReadsImages(model);

        expect(asked).toHaveBeenCalledTimes(2);
    });

    it('doesn\'t know, and asks again next time, when Ollama fails or doesn\'t say', async () => {
        const model = newModel();
        const failed = ollamaSays({success: false, error: 'unreachable'});

        expect(await modelReadsImages(model)).toBeNull();

        const unsaid = ollamaSays({success: true, readsImages: null});

        expect(await modelReadsImages(model)).toBeNull();
        expect(failed).toHaveBeenCalledTimes(1);
        expect(unsaid).toHaveBeenCalledTimes(1);
    });

    it('answers yes, without asking, when the list says the model has vision', async () => {
        const model = newModel();
        const asked = ollamaSays({success: true, readsImages: false});

        useOllamaModels.setState({modelDetails: [{name: model, capabilities: ['completion', 'vision']}]});

        expect(await modelReadsImages(model)).toBe(true);
        expect(asked).not.toHaveBeenCalled();
    });
});

describe('modelCallsTools', () => {
    const ollamaSaysTools = (response: FetchModelCallsToolsResponse) => {
        const fetchModelCallsTools = vi.fn<(model: string) => Promise<FetchModelCallsToolsResponse>>(async () => response);

        LlmService.getInstance().fetchModelCallsTools = fetchModelCallsTools;

        return fetchModelCallsTools;
    };

    it('answers yes, without asking, when the list says the model has tools', async () => {
        const model = newModel();
        const asked = ollamaSaysTools({success: true, callsTools: false});

        useOllamaModels.setState({modelDetails: [{name: model, capabilities: ['completion', 'tools']}]});

        expect(await modelCallsTools(model)).toBe(true);
        expect(asked).not.toHaveBeenCalled();
    });

    it('else asks Ollama once per model, then remembers', async () => {
        const asked = ollamaSaysTools({success: true, callsTools: false});
        const model = newModel();

        useOllamaModels.setState({modelDetails: [{name: model, capabilities: ['completion']}]});

        expect(await modelCallsTools(model)).toBe(false);
        expect(await modelCallsTools(model)).toBe(false);
        expect(asked).toHaveBeenCalledTimes(1);
    });

    it('doesn\'t know, and asks again next time, when Ollama fails or doesn\'t say', async () => {
        const model = newModel();
        const failed = ollamaSaysTools({success: false, error: 'unreachable'});

        expect(await modelCallsTools(model)).toBeNull();

        const unsaid = ollamaSaysTools({success: true, callsTools: null});

        expect(await modelCallsTools(model)).toBeNull();
        expect(failed).toHaveBeenCalledTimes(1);
        expect(unsaid).toHaveBeenCalledTimes(1);
    });

    it('keeps its answers apart from whether the model reads images', async () => {
        const model = newModel();

        ollamaSays({success: true, readsImages: true});
        ollamaSaysTools({success: true, callsTools: false});

        expect(await modelReadsImages(model)).toBe(true);
        expect(await modelCallsTools(model)).toBe(false);
    });
});

describe('modelNames', () => {
    const models: ModelInfo[] = [
        {name: 'llama3.1:8b', capabilities: ['completion', 'tools']},
        {name: 'nomic-embed-text:latest', capabilities: ['embedding']},
        {name: 'unlisted'},
        {name: 'none', capabilities: []},
    ];

    it('leaves embedding models out for text, and keeps only them for embedding', () => {
        expect(modelNames(models, 'text')).toEqual(['llama3.1:8b', 'unlisted', 'none']);
        expect(modelNames(models, 'embedding')).toEqual(['nomic-embed-text:latest', 'unlisted', 'none']);
    });

    it('keeps a model listed without capabilities, or with none, for either use, and every model without a use', () => {
        expect(modelNames(models)).toEqual(['llama3.1:8b', 'nomic-embed-text:latest', 'unlisted', 'none']);
    });
});

describe('refreshOllamaModels', () => {
    it('keeps each model\'s size and capabilities with its name', async () => {
        const details = [{name: newModel(), parameterSize: '8.0B', capabilities: ['completion', 'vision']}];

        ollamaLists(details);

        await refreshOllamaModels();

        expect(useOllamaModels.getState().models).toEqual([details[0].name]);
        expect(useOllamaModels.getState().modelDetails).toEqual(details);
    });

    it('adds vision to a text model the list leaves it out for, when Ollama says it reads images, asking once per model', async () => {
        const [gemma, llama, embedder, llava] = [newModel(), newModel(), newModel(), newModel()];
        const asked = vi.fn(async (model: string) => ({success: true as const, readsImages: model === gemma}));

        ollamaLists([
            {name: gemma, capabilities: ['completion']},
            {name: llama, capabilities: ['completion', 'tools']},
            {name: embedder, capabilities: ['embedding']},
            {name: llava, capabilities: ['completion', 'vision']},
        ]);
        LlmService.getInstance().fetchModelReadsImages = asked;

        await refreshOllamaModels();
        await settled();

        expect(useOllamaModels.getState().modelDetails.map(model => model.capabilities)).toEqual([
            ['completion', 'vision'], ['completion', 'tools'], ['embedding'], ['completion', 'vision'],
        ]);
        expect(asked.mock.calls.map(([model]) => model)).toEqual([gemma, llama]);

        await refreshOllamaModels();
        await settled();

        expect(asked).toHaveBeenCalledTimes(2);
        expect(useOllamaModels.getState().modelDetails[0].capabilities).toEqual(['completion', 'vision']);
    });

    it('drops a correction that arrives after a newer request', async () => {
        let answer: (response: FetchModelReadsImagesResponse) => void = () => {};
        const newer = [{name: newModel(), capabilities: ['completion', 'vision']}];

        LlmService.getInstance().fetchModelReadsImages = () => new Promise(resolve => { answer = resolve; });
        ollamaLists([{name: newModel(), capabilities: ['completion']}]);
        await refreshOllamaModels();

        ollamaLists(newer);
        await refreshOllamaModels();
        answer({success: true, readsImages: true});
        await settled();

        expect(useOllamaModels.getState().modelDetails).toEqual(newer);
    });
});
