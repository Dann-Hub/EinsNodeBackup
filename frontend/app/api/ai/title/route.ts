/**
 * POST /api/ai/title — generate a post title from the document content.
 * Used by the sparkle button next to the title input in BlogPanel.
 */

import { generateText } from 'ai';
import { NextResponse } from 'next/server';

import { guardAIRoute } from '@/lib/ai-auth';
import { aiModel, hasAIKey } from '@/lib/ai-models';

export async function POST(req: Request) {
  const gate = await guardAIRoute(req, 'title', 20);
  if (!gate.ok) return gate.response;

  let body: { text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const text = (body.text ?? '').trim();
  if (!text) {
    return NextResponse.json(
      { error: 'Write some content first — the title is generated from it.' },
      { status: 400 }
    );
  }

  if (!hasAIKey()) {
    return NextResponse.json(
      {
        error:
          'No AI credentials configured (set GOOGLE_VERTEX_PROJECT, ANTHROPIC_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or AI_GATEWAY_API_KEY).',
      },
      { status: 401 }
    );
  }

  try {
    const result = await generateText({
      maxOutputTokens: 200,
      model: aiModel(),
      // Titles are a shallow task — skip Gemini's default thinking (ignored
      // by non-Google providers).
      providerOptions: { google: { thinkingConfig: { thinkingBudget: 0 } } },
      system:
        'You write titles for a student association\'s blog posts and bulletins. ' +
        'Given the post content, respond with ONLY the title text: concise and specific, ' +
        'max 10 words, no surrounding quotes, no trailing period, no explanation. ' +
        'Match the language of the content.',
      prompt: `Write a title for this post:\n\n${text.slice(0, 8000)}`,
    });

    const title = result.text
      .trim()
      .split('\n')[0]
      .replace(/^["'“‘]+|["'”’]+$/g, '')
      .slice(0, 200);

    if (!title) {
      return NextResponse.json({ error: 'No title generated' }, { status: 500 });
    }

    return NextResponse.json({ title });
  } catch (error) {
    console.error('[ai/title] generation failed:', error);

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to generate a title',
      },
      { status: 500 }
    );
  }
}
