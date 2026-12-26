/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {readJsonRecord} from "../../utils/jsonRecord";


/**
 * An assumption, not a reading: Ollama never reports the window it actually allocated, and a
 * server with OLLAMA_CONTEXT_LENGTH set will differ from this.
 */
export const DEFAULT_CONTEXT_WINDOW = 4096;

export const CONTEXT_WINDOW_MIN = 512;

export const CONTEXT_WINDOW_STEP = 512;

/** Slider ceiling when ollama.show() couldn't tell us the model's real maximum. */
export const CONTEXT_WINDOW_FALLBACK_MAX = 32768;

/**
 * The largest window the slider offers for a model. Never under the smallest one, and the default may be above it. While the
 * model's own isn't known, it's at least `value`, the size set already: that one is sent, so it has to show.
 */
export const contextWindowMax = (modelMax: number | null | undefined, value: number) =>
    (modelMax ? Math.max(modelMax, CONTEXT_WINDOW_MIN) : Math.max(CONTEXT_WINDOW_FALLBACK_MAX, value));

export const MODEL_CONTEXT_STORAGE_KEY = "aiAssistantModelContext";

/**
 * null = asked, no answer; missing key = never asked. Collapsing the two would refetch a
 * model with no reported context length forever.
 */
export type ModelContextMap = Record<string, number | null>;

export const readModelContextMap = (raw: string | undefined): ModelContextMap => {
    const record = readJsonRecord(raw);

    if (!record) return {};

    const map: ModelContextMap = {};

    for (const [model, value] of Object.entries(record)) {
        if (value === null) {
            map[model] = null;
        } else if (typeof value === "number" && Number.isFinite(value) && value > 0) {
            map[model] = value;
        }
    }

    return map;
};

export const withModelContext = (map: ModelContextMap, model: string, contextLength: number | null): ModelContextMap => ({
    ...map,
    [model]: contextLength,
});

/**
 * Cloud models are proxied by the local Ollama server out to Ollama's datacenter: the weights
 * and the KV cache live there, nothing is allocated on this machine. Listed through a local
 * server their tag is `cloud` or ends in `-cloud` (`glm-5.3-flash:cloud`, `gpt-oss:120b-cloud`) — the
 * bare name is only used when calling ollama.com's API directly, which this app never does.
 */
export const isCloudModel = (model: string): boolean => /[:-]cloud$/.test(model);
