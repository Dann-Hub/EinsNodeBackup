/**
 * Server-side model resolver for the editor AI routes (/api/ai/command,
 * /api/ai/copilot). Never import from client code — it reads server env.
 *
 * Provider selection, in order:
 * 1. AI_GATEWAY_API_KEY set (or the request carries an apiKey from the editor's
 *    settings dialog) → Vercel AI Gateway, models addressed as 'provider/model'.
 * 2. Otherwise the model id picks the provider directly:
 *    gemini-* → Vertex AI when GOOGLE_VERTEX_PROJECT is set (auth via
 *      Application Default Credentials — the Cloud Run service account in
 *      production, `gcloud auth application-default login` locally; no API
 *      key involved), else Google AI Studio (GOOGLE_GENERATIVE_AI_API_KEY);
 *    anything else → Anthropic (ANTHROPIC_API_KEY).
 *
 * The default model is AI_MODEL; when unset it follows the configured
 * credentials (Claude first, then Gemini). A 'gateway-style' id like
 * 'openai/gpt-4o-mini' from the registry template is reduced to its bare
 * model name, and ids we can't serve directly fall back to the default.
 */

import { anthropic } from '@ai-sdk/anthropic';
import { google } from '@ai-sdk/google';
import { createVertex } from '@ai-sdk/google-vertex';
import { type LanguageModel, createGateway } from 'ai';

const vertexProject = () => process.env.GOOGLE_VERTEX_PROJECT;

/** The Vertex provider instance, or null when Vertex isn't configured. */
function vertexClient() {
    const project = vertexProject();
    if (!project) return null;
    return createVertex({
        project,
        location: process.env.GOOGLE_VERTEX_LOCATION || 'global',
    });
}

function defaultModel(): string {
    if (process.env.AI_MODEL) return process.env.AI_MODEL;
    if (process.env.ANTHROPIC_API_KEY) return 'claude-opus-4-8';
    if (vertexProject() || process.env.GOOGLE_GENERATIVE_AI_API_KEY) return 'gemini-3.1-flash-lite';
    return 'claude-opus-4-8';
}

export function hasAIKey(requestApiKey?: string): boolean {
    return Boolean(
        requestApiKey ||
            process.env.AI_GATEWAY_API_KEY ||
            process.env.ANTHROPIC_API_KEY ||
            process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
            vertexProject(),
    );
}

export function aiModel(requested?: string, requestApiKey?: string): LanguageModel {
    const gatewayKey = requestApiKey || process.env.AI_GATEWAY_API_KEY;
    if (gatewayKey) {
        const gateway = createGateway({ apiKey: gatewayKey });
        // The gateway needs a 'provider/model' id; default Claude via Anthropic.
        const id = requested?.includes('/') ? requested : `anthropic/${requested || defaultModel()}`;
        return gateway(id);
    }

    // Direct provider mode: reduce 'provider/model' to the bare model id.
    let id = (requested || defaultModel()).split('/').pop()!;
    // Ids we can't serve without a gateway (e.g. the template's gpt-4o-mini
    // defaults) collapse to the configured default.
    if (!/^(claude|gemini)/.test(id)) id = defaultModel().split('/').pop()!;

    if (id.startsWith('gemini')) {
        const vertex = vertexClient();
        if (vertex) return vertex(id);
        return google(id);
    }

    return anthropic(id);
}

/**
 * The "deep" tier used by grounded/research actions: a model that may think,
 * optionally a stronger one than the quick tier. Set AI_MODEL_DEEP to upgrade
 * (e.g. a pro model); unset it stays on the everyday model, which still gets
 * the benefit of search grounding.
 */
export function aiDeepModel(): LanguageModel {
    return aiModel(process.env.AI_MODEL_DEEP);
}

/**
 * Vertex's built-in Google Search tool. It is *provider-executed* — Gemini
 * runs the search inside the call and returns grounded prose — so it adds no
 * client-visible tool steps and the editor's streaming/insertion path is
 * untouched. Null unless Vertex is the active provider; AI Studio and
 * Anthropic don't offer an equivalent here.
 */
export function vertexSearchTool() {
    const vertex = vertexClient();
    if (!vertex) return null;
    return vertex.tools.googleSearch({});
}
