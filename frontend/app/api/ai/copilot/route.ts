import type { NextRequest } from 'next/server';

import { generateText } from 'ai';
import { NextResponse } from 'next/server';

import { guardAIRoute } from '@/lib/ai-auth';
import { aiModel, hasAIKey } from '@/lib/ai-models';

export async function POST(req: NextRequest) {
  // Ghost text fires on a 500ms debounce, so this is the highest-volume route;
  // the cap is generous enough for continuous writing, not for a loop.
  const gate = await guardAIRoute(req, 'copilot', 60);
  if (!gate.ok) return gate.response;

  const {
    apiKey: key,
    instructions,
    model,
    prompt,
    system,
  } = await req.json();

  if (!hasAIKey(key)) {
    return NextResponse.json(
      {
        error:
          'No AI credentials configured (set ANTHROPIC_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or AI_GATEWAY_API_KEY).',
      },
      { status: 401 }
    );
  }

  try {
    const result = await generateText({
      abortSignal: req.signal,
      instructions: instructions ?? system,
      maxOutputTokens: 50,
      model: aiModel(model, key),
      prompt,
      // Gemini 2.5 models think by default and would burn the whole 50-token
      // budget on reasoning; ghost-text completions don't need it. Ignored by
      // non-Google providers.
      providerOptions: { google: { thinkingConfig: { thinkingBudget: 0 } } },
      temperature: 0.7,
    });

    // CopilotPlugin destructures `{ text }` from the response JSON; the
    // generateText result object doesn't survive serialization (text is a
    // getter in AI SDK v7), so return the field explicitly.
    return NextResponse.json({ text: result.text });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json(null, { status: 408 });
    }

    // Ghost text fails silently in the UI, so the server log is the only
    // place a provider/auth failure is ever visible.
    console.error('[ai/copilot] completion failed:', error);

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to process AI request',
      },
      { status: 500 }
    );
  }
}
