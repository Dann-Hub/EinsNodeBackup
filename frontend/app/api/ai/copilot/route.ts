import type { NextRequest } from 'next/server';

import { generateText } from 'ai';
import { NextResponse } from 'next/server';

import { aiModel, hasAIKey } from '@/lib/ai-models';

export async function POST(req: NextRequest) {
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
      temperature: 0.7,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json(null, { status: 408 });
    }

    return NextResponse.json(
      { error: 'Failed to process AI request' },
      { status: 500 }
    );
  }
}
