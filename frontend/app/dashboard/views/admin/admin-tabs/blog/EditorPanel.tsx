'use client';

/**
 * EditorPanel — the rich-text body surface, powered by the full Plate editor-ai
 * block (npx shadcn add @plate/editor-ai).
 *
 * A full-bleed writing surface with a navy status bar (word/char count); the
 * title, save state, and actions live in BlogPanel's action bar above. The
 * editing core is `EditorKit` from components/editor/editor-kit.tsx — the
 * complete kit: AI menu (⌘+J / Space on an empty line), Copilot ghost text
 * (ctrl+space), slash commands (/), fixed + floating toolbars, tables, media,
 * callouts, columns, math, emoji, mentions, comments, suggestions, TOC,
 * drag-and-drop block handles, autoformat, and Markdown/DOCX paste.
 *
 * The AI routes (/api/ai/command, /api/ai/copilot) stream from Claude by
 * default; set AI_MODEL=gemini-* (+ GOOGLE_GENERATIVE_AI_API_KEY) for Gemini.
 *
 * Controlled by BlogPanel: pass `initialValue` (read once at mount — remount
 * via a React `key` to load a different post) and `onChange` to receive the
 * live Plate document to persist as BlogPost.content.
 */

import React, { useCallback, useMemo, useState } from 'react';
import type { Value } from 'platejs';
import { KEYS } from 'platejs';
import { Plate, usePlateEditor } from 'platejs/react';
import { ListStyleType } from '@platejs/list';

import { EditorKit } from '@/components/editor/editor-kit';
import { Editor, EditorContainer } from '@/components/ui/editor';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useBranding } from '@/context/BrandingContext';

// ---- fonts + typography, scoped to .post-editor ------------------------------
// The Plate node components handle layout/spacing; this only re-skins the
// document typography for long-form reading (Newsreader headings, Manrope body).
const SCOPED_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;0,600;1,400&family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

.post-editor { font-family:'Manrope',sans-serif; }
.post-editor [data-slate-editor] { font-family:'Manrope',sans-serif; color:oklch(34% 0.02 60); }
.post-editor [data-slate-editor] h1,
.post-editor [data-slate-editor] h2 { font-family:'Newsreader',serif; color:oklch(20% 0.02 60); }
.post-editor [data-slate-editor] h3,
.post-editor [data-slate-editor] h4 { color:oklch(24% 0.02 60); }
.post-editor [data-slate-editor] blockquote { font-family:'Newsreader',serif; font-style:italic; border-left-color:oklch(58% 0.14 85); }
.post-editor [data-slate-editor] ::selection { background:oklch(80% 0.09 85); }
`;

// A blank document — the starting point for a new post.
export const EMPTY_DOC: Value = [{ type: KEYS.p, children: [{ text: '' }] }];

// The mockup's seed bulletin, used as demo content when the editor is
// rendered without an initialValue.
const DEMO_VALUE: Value = [
    { type: KEYS.h1, children: [{ text: 'Weekly Bulletin' }] },
    {
        type: KEYS.p,
        children: [
            { text: "Experience the association's rich-text workspace, built to draft " },
            { text: 'announcements', bold: true },
            { text: ', ' },
            { text: 'meeting minutes', italic: true },
            { text: ', and member communications. Press ' },
            { text: '⌘+J', kbd: true },
            { text: ' or ' },
            { text: 'Space', kbd: true },
            { text: ' in an empty line for AI, or type ' },
            { text: '/', kbd: true },
            { text: ' for the block menu.' },
        ],
    },
    { type: KEYS.h2, children: [{ text: 'Executive Updates' }] },
    {
        type: KEYS.p,
        children: [
            { text: 'Review and refine content seamlessly. Highlight ' },
            { text: 'key decisions', highlight: true },
            { text: ' before publishing, and link out to the ' },
            { type: KEYS.link, url: '#', children: [{ text: 'membership portal' }] },
            { text: ' for context.' },
        ],
    },
    { type: KEYS.h3, children: [{ text: 'Action Items' }] },
    { type: KEYS.p, indent: 1, listStyleType: ListStyleType.Disc, children: [{ text: 'Confirm dues collection window with the treasurer' }] },
    { type: KEYS.p, indent: 1, listStyleType: ListStyleType.Disc, children: [{ text: "Draft the freshers' welcome note" }] },
    { type: KEYS.p, indent: 1, listStyleType: ListStyleType.Disc, children: [{ text: 'Schedule the next general meeting' }] },
    {
        type: KEYS.blockquote,
        children: [{ text: 'Blockquotes group callouts, resolutions, and reply chains — styled in Newsreader italic to echo the dashboard.' }],
    },
];

// Plain-text of a Plate value, for seeding the status bar.
function textOf(nodes: unknown[]): string {
    let out = '';
    for (const n of nodes) {
        const node = n as { text?: string; children?: unknown[] };
        if (typeof node.text === 'string') out += node.text;
        else if (Array.isArray(node.children)) out += textOf(node.children);
    }
    return out;
}

export interface EditorPanelProps {
    /** Initial Plate document. Read once at mount — remount via `key` to swap. */
    initialValue?: Value;
    /** Called with the live Plate document on every change (for persistence). */
    onChange?: (value: Value) => void;
    /** Fill the parent's full height (for full-screen editing) instead of a card. */
    fill?: boolean;
}

export default function EditorPanel({ initialValue, onChange: onDocChange, fill }: EditorPanelProps) {
    const brand = useBranding();
    const startValue = useMemo(() => initialValue ?? DEMO_VALUE, [initialValue]);
    const seedText = useMemo(() => textOf(startValue).trim(), [startValue]);

    const [wordCount, setWordCount] = useState(() => (seedText ? seedText.split(/\s+/).length : 0));
    const [charCount, setCharCount] = useState(() => seedText.length);

    const editor = usePlateEditor({
        plugins: EditorKit,
        value: startValue,
    });

    // onValueChange, not onChange: Plate's onChange also fires for pure
    // selection ops, so every click/arrow key would report a document change
    // and mark the post unsaved.
    const onValueChange = useCallback(
        (opts: { value: Value }) => {
            const trimmed = editor.api.string([]).trim();
            setWordCount(trimmed ? trimmed.split(/\s+/).length : 0);
            setCharCount(trimmed.length);
            onDocChange?.(opts.value);
        },
        [editor, onDocChange],
    );

    return (
        <div className={fill ? 'post-editor h-full overflow-hidden' : 'post-editor overflow-hidden rounded-lg border border-line shadow-sm'}>
            <style>{SCOPED_CSS}</style>

            {/* The Plate UI components (drag handles, toolbars) require a
                TooltipProvider ancestor — they don't self-wrap. */}
            <TooltipProvider>
            <Plate editor={editor} onValueChange={onValueChange}>
                <div className="flex flex-col" style={{ height: fill ? '100%' : 'clamp(560px, calc(100vh - 240px), 900px)', background: 'oklch(98% 0.005 90)' }}>

                    {/* editor (the fixed toolbar renders itself above the editable) */}
                    <div className="min-h-0 flex-1">
                        <EditorContainer className="h-full bg-transparent">
                            <Editor variant="demo" placeholder="Start writing your bulletin…" />
                        </EditorContainer>
                    </div>

                    {/* status bar */}
                    <div className="flex flex-shrink-0 items-center gap-5 px-5" style={{ height: 34, background: 'oklch(27% 0.08 258)', borderTop: '1px solid oklch(20% 0.05 258)', fontFamily: 'Manrope', fontSize: 11.5, color: 'oklch(72% 0.02 60)' }}>
                        <span>{wordCount} words</span>
                        <span>{charCount} characters</span>
                        <span className="ml-auto" style={{ fontFamily: "'Space Grotesk',sans-serif", letterSpacing: '0.04em' }}>{brand.name} · Rich Text · Plate</span>
                    </div>
                </div>
            </Plate>
            </TooltipProvider>
        </div>
    );
}
