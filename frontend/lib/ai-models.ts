/**
 * Server-side model resolver for the editor AI routes (/api/ai/command,
 * /api/ai/copilot). Never import from client code — it reads server env.
 *
 * Provider selection, in order:
 * 1. AI_GATEWAY_API_KEY set (or the request carries an apiKey from the editor's
 *    settings dialog) → Vercel AI Gateway, models addressed as 'provider/model'.
 * 2. Otherwise the model id picks the provider directly:
 *    gemini-* → Google (needs GOOGLE_GENERATIVE_AI_API_KEY),
 *    anything else → Anthropic (needs ANTHROPIC_API_KEY).
 *
 * The default model is AI_MODEL (defaults to claude-opus-4-8); a 'gateway-style'
 * id like 'openai/gpt-4o-mini' coming from the registry template is reduced to
 * its bare model name, and ids we can't serve directly fall back to the default.
 */

import { anthropic } from '@ai-sdk/anthropic';
import { google } from '@ai-sdk/google';
import { type LanguageModel, createGateway } from 'ai';

const DEFAULT_MODEL = () => process.env.AI_MODEL || 'claude-opus-4-8';

export function hasAIKey(requestApiKey?: string): boolean {
    return Boolean(
        requestApiKey ||
            process.env.AI_GATEWAY_API_KEY ||
            process.env.ANTHROPIC_API_KEY ||
            process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    );
}

export function aiModel(requested?: string, requestApiKey?: string): LanguageModel {
    const gatewayKey = requestApiKey || process.env.AI_GATEWAY_API_KEY;
    if (gatewayKey) {
        const gateway = createGateway({ apiKey: gatewayKey });
        // The gateway needs a 'provider/model' id; default Claude via Anthropic.
        const id = requested?.includes('/') ? requested : `anthropic/${requested || DEFAULT_MODEL()}`;
        return gateway(id);
    }

    // Direct provider mode: reduce 'provider/model' to the bare model id.
    let id = (requested || DEFAULT_MODEL()).split('/').pop()!;
    // Ids we can't serve without a gateway (e.g. the template's gpt-4o-mini
    // defaults) collapse to the configured default.
    if (!/^(claude|gemini)/.test(id)) id = DEFAULT_MODEL().split('/').pop()!;

    return id.startsWith('gemini') ? google(id) : anthropic(id);
}
