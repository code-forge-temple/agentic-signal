/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {create} from 'zustand';
import {LlmService} from '../services/llm/llmService';
import {ModelInfo} from '../services/llm/types';
import {savedOllamaHost} from '../context/settingsStorage';

type OllamaModelsState = {
    /** The models Ollama last listed; empty while it can't be reached. */
    models: string[];
    /**
     * The same models with their size and capabilities, "vision" added where the list leaves it out (correctVision):
     * what the AI Buddy is told it can choose from.
     */
    modelDetails: ModelInfo[];
    /** Ollama answered the last fetch. */
    reachable: boolean;
    isFetching: boolean;
};

/**
 * The models Ollama has, one list for the whole app: the chat, the LLM and RAG nodes and Settings all show it, so a
 * fetch by any of them (Settings after a model is pulled or deleted, a node opening its settings) updates every one.
 */
export const useOllamaModels = create<OllamaModelsState>(() => ({models: [], modelDetails: [], reachable: false, isFetching: false}));

let newestRequest = 0;
// The host the list is for; null before the first fetch.
let listedHost: string | null = null;

const VISION = 'vision';

// Ollama's answers to whether a model reads images, per host and model; a failed or unanswered question is asked again.
const readsImagesByModel = new Map<string, boolean>();

/**
 * Whether `model` reads images: yes when the list says "vision", else as Ollama's details of the model say, asked once
 * per host and model; null when Ollama doesn't say or can't be asked. Ollama 0.30's list leaves "vision" out for some
 * models that read images (gemma3, medgemma1.5), so the list's silence isn't a no.
 */
export async function modelReadsImages (model: string): Promise<boolean | null> {
    const listed = useOllamaModels.getState().modelDetails.find(details => details.name === model);

    if (listed?.capabilities?.includes(VISION)) return true;

    const key = `${savedOllamaHost()}\n${model}`;
    const known = readsImagesByModel.get(key);

    if (known !== undefined) return known;

    const response = await LlmService.getInstance().fetchModelReadsImages(model);

    if (!response.success || response.readsImages === null) return null;

    readsImagesByModel.set(key, response.readsImages);

    return response.readsImages;
}

// A model that writes text and isn't listed as reading images: Ollama's details of it may still say it does.
const mayReadImages = ({capabilities}: ModelInfo) =>
    Boolean(capabilities?.includes('completion') && !capabilities.includes(VISION));

/**
 * Adds "vision" to the listed models that read images though the list doesn't say so, once Ollama has answered for
 * each. Asked once per host and model (modelReadsImages), so a fetch after a pull asks only about the new model. An
 * answer that comes after a newer request is dropped.
 */
async function correctVision (models: ModelInfo[], isNewest: () => boolean): Promise<void> {
    const corrected = await Promise.all(models.map(async model => mayReadImages(model) && await modelReadsImages(model.name)
        ? {...model, capabilities: [...(model.capabilities ?? []), VISION]}
        : model));

    if (isNewest() && corrected.some((model, index) => model !== models[index])) {
        useOllamaModels.setState({modelDetails: corrected});
    }
}

/**
 * Asks Ollama for its models, unless the current host's list is known or already being asked for: for a node that
 * needs the list as soon as it appears (a workflow just loaded, before anything else asked). Failures are left to
 * the next asker.
 */
export function ensureOllamaModels (): void {
    const {reachable, isFetching} = useOllamaModels.getState();

    if (isFetching || (reachable && listedHost === savedOllamaHost())) return;

    refreshOllamaModels().catch(() => { /* Ollama can't be reached: nothing is known, so nothing is flagged */ });
}

/**
 * Asks Ollama for its models. The newest request's answer is the one the list keeps. Resolves to the names; rejects
 * with why Ollama couldn't be asked, or resolves to null when a newer request has taken over from a failed one.
 * A host that changed since the last fetch shows nothing until it answers: it may be a wrong one.
 */
export async function refreshOllamaModels (): Promise<string[] | null> {
    const request = ++newestRequest;
    const isNewest = () => request === newestRequest;
    const host = savedOllamaHost();

    if (host !== listedHost) {
        listedHost = host;
        useOllamaModels.setState({models: [], modelDetails: [], reachable: false});
    }

    useOllamaModels.setState({isFetching: true});

    try {
        const response = await LlmService.getInstance().fetchModels();

        if (!response.success) throw new Error(response.error);

        const names = response.models.map(model => model.name);

        if (isNewest()) {
            useOllamaModels.setState({models: names, modelDetails: response.models, reachable: true});
            void correctVision(response.models, isNewest);
        }

        return names;
    } catch (error) {
        if (!isNewest()) return null;

        useOllamaModels.setState({models: [], modelDetails: [], reachable: false});
        throw error;
    } finally {
        if (isNewest()) useOllamaModels.setState({isFetching: false});
    }
}
