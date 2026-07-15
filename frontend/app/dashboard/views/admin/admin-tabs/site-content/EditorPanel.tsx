'use client';

/**
 * GesaEditor — GESA Editor body surface, powered by the full Plate editor-ai
 * block (npx shadcn add @plate/editor-ai).
 *
 * The chrome (window bar + status bar) is the "GESA Editor" navy design; the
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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Value } from 'platejs';
import { KEYS } from 'platejs';
import { Plate, usePlateEditor } from 'platejs/react';
import { ListStyleType } from '@platejs/list';

import { EditorKit } from '@/components/editor/editor-kit';
import { Editor, EditorContainer } from '@/components/ui/editor';
import { TooltipProvider } from '@/components/ui/tooltip';

// ---- fonts + typography, scoped to .gesa-editor ------------------------------
// The Plate node components handle layout/spacing; this only re-skins the
// document typography to the GESA look (Newsreader headings, Manrope body).
const SCOPED_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;0,600;1,400&family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

.gesa-editor { font-family:'Manrope',sans-serif; }
.gesa-editor [data-slate-editor] { font-family:'Manrope',sans-serif; color:oklch(34% 0.02 60); }
.gesa-editor [data-slate-editor] h1,
.gesa-editor [data-slate-editor] h2 { font-family:'Newsreader',serif; color:oklch(20% 0.02 60); }
.gesa-editor [data-slate-editor] h3,
.gesa-editor [data-slate-editor] h4 { color:oklch(24% 0.02 60); }
.gesa-editor [data-slate-editor] blockquote { font-family:'Newsreader',serif; font-style:italic; border-left-color:oklch(58% 0.14 85); }
.gesa-editor [data-slate-editor] ::selection { background:oklch(80% 0.09 85); }
`;

// A blank document — the starting point for a new post.
export const EMPTY_DOC: Value = [{ type: KEYS.p, children: [{ text: '' }] }];

// The mockup's seed bulletin, used as demo content when the editor is
// rendered without an initialValue.
const DEMO_VALUE: Value = [
    { type: KEYS.h1, children: [{ text: 'GESA UENR — Weekly Bulletin' }] },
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

export interface GesaEditorProps {
    /** Initial Plate document. Read once at mount — remount via `key` to swap. */
    initialValue?: Value;
    /** Called with the live Plate document on every change (for persistence). */
    onChange?: (value: Value) => void;
    /** Saved-state label shown in the window chrome (e.g. "Saved", "Saving…"). */
    savedLabel?: string;
    /** Fill the parent's full height (for full-screen editing) instead of a card. */
    fill?: boolean;
}

export default function EditorPanel({ initialValue, onChange: onDocChange, savedLabel, fill }: GesaEditorProps) {
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const startValue = useMemo(() => initialValue ?? DEMO_VALUE, [initialValue]);
    const seedText = useMemo(() => textOf(startValue).trim(), [startValue]);

    const [wordCount, setWordCount] = useState(() => (seedText ? seedText.split(/\s+/).length : 0));
    const [charCount, setCharCount] = useState(() => seedText.length);
    // When the parent controls the saved label, defer to it; else self-manage.
    const [localSave, setLocalSave] = useState('Saved');
    const saveLabel = savedLabel ?? localSave;

    const editor = usePlateEditor({
        plugins: EditorKit,
        value: startValue,
    });

    const onChange = useCallback(
        (opts: { value: Value }) => {
            const trimmed = editor.api.string([]).trim();
            setWordCount(trimmed ? trimmed.split(/\s+/).length : 0);
            setCharCount(trimmed.length);
            onDocChange?.(opts.value);
            // Only self-manage the saved label when the parent isn't driving it.
            if (savedLabel === undefined) {
                setLocalSave('Saving…');
                if (saveTimer.current) clearTimeout(saveTimer.current);
                saveTimer.current = setTimeout(() => setLocalSave('Saved'), 700);
            }
        },
        [editor, onDocChange, savedLabel],
    );

    // clear the pending "Saved" debounce on unmount
    useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

    return (
        <div className={fill ? 'gesa-editor h-full overflow-hidden' : 'gesa-editor overflow-hidden rounded-lg border border-line shadow-sm'}>
            <style>{SCOPED_CSS}</style>

            {/* The Plate UI components (drag handles, toolbars) require a
                TooltipProvider ancestor — they don't self-wrap. */}
            <TooltipProvider>
            <Plate editor={editor} onChange={onChange}>
                <div className="flex flex-col" style={{ height: fill ? '100%' : 'clamp(560px, calc(100vh - 240px), 900px)', background: 'oklch(98% 0.005 90)' }}>

                    {/* window chrome */}
                    <div className="flex flex-shrink-0 items-center gap-[14px] px-[18px]" style={{ height: 44, background: 'oklch(24% 0.07 258)', borderBottom: '1px solid oklch(18% 0.05 258)' }}>
                        <div className="ml-1.5 flex items-center gap-[9px]">
                            <span className="inline-flex items-center justify-center" style={{ width: 20, height: 20, borderRadius: '50%', background: 'oklch(78% 0.12 85)', fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 10, color: 'oklch(25% 0.03 45)' }}>G</span>
                            <span style={{ fontFamily: "'Newsreader',serif", fontSize: 15, fontWeight: 500, color: 'oklch(94% 0.01 85)', letterSpacing: '0.01em' }}>GESA Editor</span>
                        </div>
                        <span style={{ fontFamily: 'Manrope', fontSize: 12, color: 'oklch(65% 0.02 60)' }}>— Bulletin Draft</span>
                        <div className="ml-auto flex items-center gap-1.5" style={{ fontFamily: 'Manrope', fontSize: 11.5, color: 'oklch(70% 0.02 60)' }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'oklch(72% 0.14 150)' }} />
                            {saveLabel}
                        </div>
                    </div>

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
                        <span className="ml-auto" style={{ fontFamily: "'Space Grotesk',sans-serif", letterSpacing: '0.04em' }}>GESA UENR · Rich Text · Plate</span>
                    </div>
                </div>
            </Plate>
            </TooltipProvider>
        </div>
    );
}
