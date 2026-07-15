/**
 * POST /api/ai/command — Claude-backed editor AI actions for the GESA Editor.
 *
 * Runs server-side (the route handler), so ANTHROPIC_API_KEY never reaches the
 * browser — it is NOT a NEXT_PUBLIC_ var. Uses the Vercel AI SDK's Anthropic
 * provider (@ai-sdk/anthropic) because the client streams the text deltas back
 * into the editor. Model defaults to claude-opus-4-8 (override with AI_MODEL,
 * e.g. claude-haiku-4-5 / claude-sonnet-5 for cheaper, faster editor actions).
 */

import { anthropic } from '@ai-sdk/anthropic';
import { streamText } from 'ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

type Action = 'improve' | 'fix' | 'shorter' | 'longer' | 'summarize' | 'continue' | 'custom';

// Each action's job. All share: output only the result, Markdown, no preamble.
const BASE_RULES =
    'Output ONLY the resulting text as Markdown. Do not add any preamble, ' +
    'explanation, or wrapping code fences. Preserve the original language.';

const SYSTEM_BY_ACTION: Record<Action, string> = {
    improve: `You improve the writing quality, clarity, and flow of the given text while preserving its meaning and structure. ${BASE_RULES}`,
    fix: `You correct spelling, grammar, and punctuation in the given text. Change nothing else. ${BASE_RULES}`,
    shorter: `You make the given text more concise while preserving its key information and tone. ${BASE_RULES}`,
    longer: `You expand the given text with relevant detail and elaboration while preserving its meaning and tone. ${BASE_RULES}`,
    summarize: `You write a brief, faithful summary of the given text as a short paragraph. ${BASE_RULES}`,
    continue: `You continue writing naturally from where the given text ends, matching its voice, tone, and formatting. Do not repeat the existing text. ${BASE_RULES}`,
    custom: `You are a writing assistant editing a document. Apply the user's instruction to the given text. ${BASE_RULES}`,
};

const ACTIONS = new Set<Action>(['improve', 'fix', 'shorter', 'longer', 'summarize', 'continue', 'custom']);

export async function POST(req: Request) {
    let body: { action?: string; text?: string; instruction?: string };
    try {
        body = await req.json();
    } catch {
        return new Response('Invalid JSON body', { status: 400 });
    }

    const action = body.action as Action;
    const text = (body.text ?? '').toString();

    if (!action || !ACTIONS.has(action)) {
        return new Response('Unknown or missing action', { status: 400 });
    }
    if (action !== 'continue' && !text.trim()) {
        return new Response('No text provided', { status: 400 });
    }

    const system = SYSTEM_BY_ACTION[action];
    const prompt =
        action === 'custom'
            ? `Instruction: ${body.instruction ?? ''}\n\nText:\n${text}`
            : action === 'continue'
              ? `Continue this text:\n\n${text}`
              : `Text:\n\n${text}`;

    try {
        const result = streamText({
            model: anthropic(process.env.AI_MODEL || 'claude-opus-4-8'),
            system,
            prompt,
        });
        return result.toTextStreamResponse();
    } catch (err) {
        const message = err instanceof Error ? err.message : 'AI request failed';
        // Most likely a missing/invalid ANTHROPIC_API_KEY.
        return new Response(message, { status: 500 });
    }
}
