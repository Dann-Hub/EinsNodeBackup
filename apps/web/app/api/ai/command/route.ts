import type {
  ChatMessage,
  ToolName,
} from '@/components/editor/use-chat';
import type { NextRequest } from 'next/server';

import {
  type LanguageModel,
  type UIMessageStreamWriter,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateText,
  Output,
  stepCountIs,
  streamText,
  tool,
  toUIMessageStream,
} from 'ai';
import { NextResponse } from 'next/server';
import { type SlateEditor, createSlateEditor, nanoid } from 'platejs';
import { z } from 'zod';

import { BaseEditorKit } from '@/components/editor/editor-base-kit';
import { guardAIRoute } from '@/lib/ai-auth';
import {
  aiDeepModel,
  aiModel,
  hasAIKey,
  vertexSearchTool,
} from '@/lib/ai-models';
import { appDataTools } from '@/lib/ai-tools';
import { markdownJoinerTransform } from '@/lib/markdown-joiner-transform';

import {
  buildEditTableMultiCellPrompt,
  getChooseToolPrompt,
  getCommentPrompt,
  getEditPrompt,
  getGeneratePrompt,
} from './prompt';

// Editor actions are shallow writing tasks — Gemini 2.5's default thinking
// only adds latency here. Ignored by non-Google providers.
const NO_THINKING = {
  google: { thinkingConfig: { thinkingBudget: 0 } },
} as const;

/**
 * Errors thrown inside `execute` land here, not in the route's try/catch — by
 * then the response headers are already out. Without this the SDK swallows
 * them into a bare "An error occurred.", which is all the editor's toast ever
 * showed: a Vertex 403, lapsed ADC, and an exhausted quota looked identical.
 */
const streamError = (error: unknown) => {
  console.error('[ai/command] stream failed:', error);

  return error instanceof Error ? error.message : 'AI request failed';
};

export async function POST(req: NextRequest) {
  const gate = await guardAIRoute(req, 'command', 20);
  if (!gate.ok) return gate.response;

  const { apiKey: key, ctx, messages: messagesRaw, model } = await req.json();

  const { children, selection, toolName: toolNameParam } = ctx;

  const editor = createSlateEditor({
    plugins: BaseEditorKit,
    selection,
    value: children,
  });

  if (!hasAIKey(key)) {
    return NextResponse.json(
      {
        error:
          'No AI credentials configured (set ANTHROPIC_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or AI_GATEWAY_API_KEY).',
      },
      { status: 401 }
    );
  }

  const isSelecting = editor.api.isExpanded();

  // Claude/Gemini picked from AI_MODEL (or the request's model/apiKey).
  const resolvedModel = aiModel(model, key);

  try {
    const stream = createUIMessageStream<ChatMessage>({
      onError: streamError,
      execute: async ({ writer }) => {
        let toolName = toolNameParam;

        // Deep tier: grounded generation over a real tool loop. Web search is
        // provider-executed (Gemini runs it inside the call); the app-data
        // tools run here and feed their results back for another step, which
        // is why this needs stopWhen. Thinking is deliberately left on —
        // research is the one editor action worth the latency.
        if (toolName === 'research') {
          const searchTool = vertexSearchTool();

          const result = streamText({
            experimental_transform: markdownJoinerTransform(),
            model: aiDeepModel(),
            prompt: getGeneratePrompt(editor, {
              isSelecting,
              messages: messagesRaw,
            }),
            stopWhen: stepCountIs(6),
            tools: {
              ...appDataTools({
                backendUrl: gate.backendUrl,
                token: gate.token,
              }),
              ...(searchTool ? { google_search: searchTool } : {}),
            },
          });

          writer.merge(
            toUIMessageStream({
              onError: streamError,
              sendFinish: false,
              // Grounded claims should be checkable: the menu lists these
              // next to Accept so a writer can verify before publishing.
              // Only the search path produces them; app-data tools don't.
              sendSources: true,
              stream: result.stream,
            })
          );

          return;
        }

        if (!toolName) {
          const prompt = getChooseToolPrompt({
            isSelecting,
            messages: messagesRaw,
          });

          const enumOptions = isSelecting
            ? ['generate', 'edit', 'comment']
            : ['generate', 'comment'];

          const { output: AIToolName } = await generateText({
            model: resolvedModel,
            output: Output.choice({ options: enumOptions }),
            prompt,
            providerOptions: NO_THINKING,
          });

          writer.write({
            data: AIToolName as ToolName,
            type: 'data-toolName',
          });

          toolName = AIToolName;
        }

        const tools = {
          comment: getCommentTool(editor, {
            messagesRaw,
            model: resolvedModel,
            writer,
          }),
          table: getTableTool(editor, {
            messagesRaw,
            model: resolvedModel,
            writer,
          }),
        };

        const result = streamText({
          experimental_transform: markdownJoinerTransform(),
          model: resolvedModel,
          providerOptions: NO_THINKING,
          // Only reaches the model on the comment/table tool paths (edit and
          // generate replace `messages` in prepareStep). Must be non-empty:
          // Anthropic rejects empty text content blocks.
          prompt: 'Use the selected tool.',
          tools,
          prepareStep: async (step) => {
            if (toolName === 'comment') {
              return {
                ...step,
                toolChoice: { toolName: 'comment', type: 'tool' },
              };
            }

            if (toolName === 'edit') {
              const [editPrompt, editType] = getEditPrompt(editor, {
                isSelecting,
                messages: messagesRaw,
              });

              // Table editing uses the table tool
              if (editType === 'table') {
                return {
                  ...step,
                  toolChoice: { toolName: 'table', type: 'tool' },
                };
              }

              return {
                ...step,
                activeTools: [],
                model: resolvedModel,
                messages: [
                  {
                    content: editPrompt,
                    role: 'user',
                  },
                ],
              };
            }

            if (toolName === 'generate') {
              const generatePrompt = getGeneratePrompt(editor, {
                isSelecting,
                messages: messagesRaw,
              });

              return {
                ...step,
                activeTools: [],
                messages: [
                  {
                    content: generatePrompt,
                    role: 'user',
                  },
                ],
                model: resolvedModel,
              };
            }
          },
        });

        writer.merge(
          toUIMessageStream({
            onError: streamError,
            sendFinish: false,
            stream: result.stream,
            tools,
          })
        );
      },
    });

    return createUIMessageStreamResponse({ stream });
  } catch {
    return NextResponse.json(
      { error: 'Failed to process AI request' },
      { status: 500 }
    );
  }
}

const getCommentTool = (
  editor: SlateEditor,
  {
    messagesRaw,
    model,
    writer,
  }: {
    messagesRaw: ChatMessage[];
    model: LanguageModel;
    writer: UIMessageStreamWriter<ChatMessage>;
  }
) =>
  tool({
    description: 'Comment on the content',
    inputSchema: z.object({}),
    strict: true,
    execute: async () => {
      const commentSchema = z.object({
        blockId: z
          .string()
          .describe(
            'The id of the starting block. If the comment spans multiple blocks, use the id of the first block.'
          ),
        comment: z
          .string()
          .describe('A brief comment or explanation for this fragment.'),
        content: z
          .string()
          .describe(
            String.raw`The original document fragment to be commented on.It can be the entire block, a small part within a block, or span multiple blocks. If spanning multiple blocks, separate them with two \n\n.`
          ),
      });

      const { elementStream } = streamText({
        model,
        output: Output.array<z.infer<typeof commentSchema>>({
          element: commentSchema,
        }),
        providerOptions: NO_THINKING,
        prompt: getCommentPrompt(editor, {
          messages: messagesRaw,
        }),
      });

      for await (const comment of elementStream) {
        writer.write({
          id: nanoid(),
          data: {
            comment,
            status: 'streaming',
          },
          type: 'data-comment',
        });
      }

      writer.write({
        id: nanoid(),
        data: {
          comment: null,
          status: 'finished',
        },
        type: 'data-comment',
      });
    },
  });

const getTableTool = (
  editor: SlateEditor,
  {
    messagesRaw,
    model,
    writer,
  }: {
    messagesRaw: ChatMessage[];
    model: LanguageModel;
    writer: UIMessageStreamWriter<ChatMessage>;
  }
) =>
  tool({
    description: 'Edit table cells',
    inputSchema: z.object({}),
    strict: true,
    execute: async () => {
      const cellUpdateSchema = z.object({
        content: z
          .string()
          .describe(
            String.raw`The new content for the cell. Can contain multiple paragraphs separated by \n\n.`
          ),
        id: z.string().describe('The id of the table cell to update.'),
      });

      const { elementStream } = streamText({
        model,
        output: Output.array<z.infer<typeof cellUpdateSchema>>({
          element: cellUpdateSchema,
        }),
        providerOptions: NO_THINKING,
        prompt: buildEditTableMultiCellPrompt(editor, messagesRaw),
      });

      for await (const cellUpdate of elementStream) {
        writer.write({
          id: nanoid(),
          data: {
            cellUpdate,
            status: 'streaming',
          },
          type: 'data-table',
        });
      }

      writer.write({
        id: nanoid(),
        data: {
          cellUpdate: null,
          status: 'finished',
        },
        type: 'data-table',
      });
    },
  });
