/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ModelInfo} from "../../../../../services/llm/types";
import {isCloudModel} from "../../../../../services/llm/contextWindow";


// One model as the AI Buddy reads it: its name, then its size, capabilities and "cloud", those that are known.
function modelLine ({name, parameterSize, capabilities}: ModelInfo): string {
    const traits = [parameterSize, capabilities?.join(", "), isCloudModel(name) ? "cloud" : undefined].filter(Boolean);

    return `- ${name}${traits.length > 0 ? ` (${traits.join("; ")})` : ""}`;
}

/**
 * Added to the AI Buddy's instructions: the models the user's Ollama has, with what each can do, and how to pick one
 * for a workflow's AI nodes: a local one unless the user asks for a cloud one. Empty when no model is known.
 */
export function chatModelsPrompt (models: ModelInfo[]): string {
    if (models.length === 0) return "";

    /* eslint-disable max-len */
    return `

---

## Ollama models

The user's Ollama has these models, each with its size and capabilities: completion writes text, tools calls tools, thinking thinks before answering, vision reads images, embedding turns text into vectors for RAG. A cloud model runs on Ollama's servers, so a workflow that uses it sends its data there.

${models.map(modelLine).join("\n")}

When a workflow needs a model, use a name from this list, exactly as written:
- the \`model\` of an LLM Process node's agent and of its subagents (\`type: "llm-process"\`, the two entries of \`agents\`): a model with completion; with tools when tools are connected to it, and with vision when its input holds images;
- a RAG node's \`embeddingModel\` (\`type: "rag"\`): a model with embedding;
- a local model rather than a cloud one, unless the user asks for a cloud model or no local one fits; say when you chose a cloud model;
- when no model on the list fits, say what kind is missing and suggest pulling one in Settings → Ollama.`;
    /* eslint-enable max-len */
}
