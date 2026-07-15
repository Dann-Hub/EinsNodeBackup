'use client';

/**
 * GesaEditor — GESA Editor body surface, powered by the Plate.js runtime.
 *
 * The chrome (window bar + dark toolbar + status bar) is the faithful
 * "GESA Editor.dc.html" Claude Design mockup; the editing core is the real
 * Plate/Slate runtime (platejs 53), so the document is structured Plate JSON —
 * the storage format for BlogPost.content. Toolbar buttons call actual Plate
 * transforms (editor.tf.*, toggleList, toggleCodeBlock, insertLink), not
 * document.execCommand.
 *
 * Controlled by BlogPanel: pass `initialValue` (read once at mount — remount via
 * a React `key` to load a different post) and `onChange` to receive the live
 * Plate document to persist. Block elements are rendered by the small components
 * below (Plate renders marks with default tags, but element plugins need one).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Value } from 'platejs';
import { KEYS } from 'platejs';
import {
    Plate,
    PlateContent,
    PlateElement,
    usePlateEditor,
    type PlateElementProps,
} from 'platejs/react';
import {
    BoldPlugin,
    ItalicPlugin,
    UnderlinePlugin,
    StrikethroughPlugin,
    CodePlugin,
    HighlightPlugin,
    H1Plugin,
    H2Plugin,
    H3Plugin,
    BlockquotePlugin,
    HorizontalRulePlugin,
} from '@platejs/basic-nodes/react';
import { FontColorPlugin, FontSizePlugin, TextAlignPlugin } from '@platejs/basic-styles/react';
import { IndentPlugin } from '@platejs/indent/react';
import { ListPlugin } from '@platejs/list/react';
import { toggleList, ListStyleType } from '@platejs/list';
import { CodeBlockPlugin, CodeLinePlugin } from '@platejs/code-block/react';
import { toggleCodeBlock } from '@platejs/code-block';
import { LinkPlugin } from '@platejs/link/react';
import { insertLink } from '@platejs/link';
import { MarkdownPlugin, deserializeMd, serializeMd } from '@platejs/markdown';

// ---- fonts + styling, scoped to .gesa-editor --------------------------------
const SCOPED_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;0,600;1,400&family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

.gesa-editor { font-family:'Manrope',sans-serif; }
.gesa-doc:focus, .gesa-doc [contenteditable]:focus { outline:none; }
.gesa-doc [data-slate-placeholder] { color:oklch(72% 0.01 85) !important; opacity:1 !important; }
.gesa-h1 { font-family:'Newsreader',serif; font-weight:600; font-size:40px; line-height:1.15; letter-spacing:-0.015em; color:oklch(20% 0.02 60); margin:0 0 8px; }
.gesa-h2 { font-family:'Newsreader',serif; font-weight:600; font-size:28px; line-height:1.2; letter-spacing:-0.01em; color:oklch(22% 0.02 60); margin:34px 0 4px; }
.gesa-h3 { font-family:'Manrope',sans-serif; font-weight:700; font-size:19px; color:oklch(24% 0.02 60); margin:26px 0 2px; }
.gesa-p { font-size:16.5px; line-height:1.7; color:oklch(34% 0.02 60); margin:12px 0; }
.gesa-li { display:list-item; }
.gesa-a { color:oklch(48% 0.13 250); text-decoration:underline; text-underline-offset:2px; }
.gesa-bq { margin:16px 0; padding:6px 0 6px 22px; border-left:3px solid oklch(58% 0.14 85); font-family:'Newsreader',serif; font-style:italic; font-size:18px; color:oklch(38% 0.02 60); }
.gesa-pre { margin:18px 0; background:oklch(23% 0.07 258); border-radius:8px; padding:18px 20px; overflow:auto; }
.gesa-codeline { font-family:'JetBrains Mono',monospace; font-size:14px; color:oklch(90% 0.02 85); line-height:1.6; }
.gesa-doc code { font-family:'JetBrains Mono',monospace; font-size:0.88em; background:oklch(92% 0.02 85); color:oklch(30% 0.06 45); padding:2px 6px; border-radius:4px; }
.gesa-doc mark { background:oklch(88% 0.13 95); color:inherit; padding:1px 2px; border-radius:3px; }
.gesa-doc hr { border:none; border-top:1px solid oklch(80% 0.02 85); margin:22px 0; }
.gesa-doc ::selection { background:oklch(80% 0.09 85); }

.gesa-tb-btn { display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; border:none; border-radius:7px; background:transparent; color:oklch(88% 0.01 85); cursor:pointer; padding:0; }
.gesa-tb-btn:hover { background:oklch(33% 0.06 258); color:oklch(97% 0.01 85); }
.gesa-tb-div { width:1px; height:22px; background:oklch(37% 0.05 258); margin:0 4px; }
.gesa-ai-btn { display:inline-flex; align-items:center; gap:6px; height:32px; padding:0 12px; border:none; border-radius:7px; background:linear-gradient(135deg,oklch(60% 0.15 85),oklch(72% 0.14 90)); color:oklch(22% 0.03 45); font-family:'Manrope'; font-weight:700; font-size:12.5px; cursor:pointer; }
.gesa-ai-btn:hover { filter:brightness(1.06); }
.gesa-block-btn { display:inline-flex; align-items:center; gap:8px; height:32px; padding:0 10px 0 12px; border:1px solid oklch(37% 0.06 258); border-radius:7px; background:oklch(31% 0.06 258); color:oklch(90% 0.01 85); font-family:'Manrope'; font-weight:600; font-size:12.5px; cursor:pointer; min-width:118px; justify-content:space-between; }
.gesa-block-btn:hover { background:oklch(36% 0.07 258); }
.gesa-step-btn { width:30px; height:32px; border:none; background:oklch(31% 0.06 258); color:oklch(85% 0.01 85); font-size:16px; cursor:pointer; }
.gesa-step-btn:hover { background:oklch(36% 0.07 258); }
.gesa-menu-item { display:flex; align-items:center; gap:10px; width:100%; text-align:left; border:none; background:transparent; padding:8px 10px; border-radius:6px; cursor:pointer; font-family:'Manrope'; font-size:13.5px; color:oklch(28% 0.02 60); }
.gesa-menu-item:hover { background:oklch(94% 0.03 85); }
.gesa-swatch { width:22px; height:22px; border-radius:5px; border:1px solid oklch(85% 0.01 85 / 0.6); cursor:pointer; transition:transform .12s; }
.gesa-swatch:hover { transform:scale(1.12); }
`;

const SWATCHES = ['#1f2430', '#8a5a2b', '#b8863b', '#2f6f4f', '#2b5d8a', '#8a2b3f', '#e0a92e', '#c65d3b', '#4a7c59', '#3f6ea5', '#a04156', '#6b6b6b'];

const BLOCK_TYPES: { tag: string; name: string; size: string; type: string }[] = [
    { tag: '¶', name: 'Paragraph', size: '14px', type: KEYS.p },
    { tag: 'H1', name: 'Heading 1', size: '15px', type: KEYS.h1 },
    { tag: 'H2', name: 'Heading 2', size: '14px', type: KEYS.h2 },
    { tag: 'H3', name: 'Heading 3', size: '13px', type: KEYS.h3 },
    { tag: '❝', name: 'Quote', size: '14px', type: KEYS.blockquote },
];

const LABEL_BY_TYPE: Record<string, string> = {
    [KEYS.p]: 'Paragraph',
    [KEYS.h1]: 'Heading 1',
    [KEYS.h2]: 'Heading 2',
    [KEYS.h3]: 'Heading 3',
    [KEYS.blockquote]: 'Quote',
    [KEYS.codeBlock]: 'Code block',
    [KEYS.codeLine]: 'Code block',
};

// A blank document — the starting point for a new post.
export const EMPTY_DOC: Value = [{ type: KEYS.p, children: [{ text: '' }] }];

// Plate JSON — the mockup's seed bulletin, used as demo content when the
// editor is rendered without an initialValue.
const DEMO_VALUE: Value = [
    { type: KEYS.h1, children: [{ text: 'GESA UENR — Weekly Bulletin' }] },
    {
        type: KEYS.p,
        children: [
            { text: "Experience the association's rich-text workspace, built to draft " },
            { text: 'announcements', bold: true },
            { text: ', ' },
            { text: 'meeting minutes', italic: true },
            { text: ', and member communications. Every control in the toolbar above is live — try them out.' },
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
    { type: KEYS.h2, children: [{ text: 'Formatting Toolkit' }] },
    {
        type: KEYS.p,
        children: [
            { text: 'Structure your content with headings, lists, and quotes. Apply marks like ' },
            { text: 'bold', bold: true },
            { text: ', ' },
            { text: 'italic', italic: true },
            { text: ', ' },
            { text: 'underline', underline: true },
            { text: ', ' },
            { text: 'strikethrough', strikethrough: true },
            { text: ', and ' },
            { text: 'code', code: true },
            { text: '.' },
        ],
    },
    {
        type: KEYS.blockquote,
        children: [{ text: 'Blockquotes group callouts, resolutions, and reply chains — styled in Newsreader italic to echo the dashboard.' }],
    },
    { type: KEYS.h3, children: [{ text: 'Action Items' }] },
    { type: KEYS.p, indent: 1, listStyleType: ListStyleType.Disc, children: [{ text: 'Confirm dues collection window with the treasurer' }] },
    { type: KEYS.p, indent: 1, listStyleType: ListStyleType.Disc, children: [{ text: "Draft the freshers' welcome note" }] },
    { type: KEYS.p, indent: 1, listStyleType: ListStyleType.Disc, children: [{ text: 'Schedule the next general meeting' }] },
    {
        type: KEYS.codeBlock,
        children: [
            { type: KEYS.codeLine, children: [{ text: 'function greet(member) {' }] },
            { type: KEYS.codeLine, children: [{ text: '  console.info("Welcome, " + member.name);' }] },
            { type: KEYS.codeLine, children: [{ text: '}' }] },
        ],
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

// ---- block element components (marks render with Plate defaults) ------------
const H1El = (p: PlateElementProps) => <PlateElement {...p} as="h1" className="gesa-h1" />;
const H2El = (p: PlateElementProps) => <PlateElement {...p} as="h2" className="gesa-h2" />;
const H3El = (p: PlateElementProps) => <PlateElement {...p} as="h3" className="gesa-h3" />;
const BlockquoteEl = (p: PlateElementProps) => <PlateElement {...p} as="blockquote" className="gesa-bq" />;
const CodeBlockEl = (p: PlateElementProps) => <PlateElement {...p} as="pre" className="gesa-pre" />;
const CodeLineEl = (p: PlateElementProps) => <PlateElement {...p} as="div" className="gesa-codeline" />;
const HrEl = (p: PlateElementProps) => (
    <PlateElement {...p}>
        <div contentEditable={false}>
            <hr />
        </div>
        {p.children}
    </PlateElement>
);
const LinkEl = (p: PlateElementProps) => {
    const url = (p.element as { url?: string }).url;
    return <PlateElement {...p} as="a" className="gesa-a" attributes={{ ...p.attributes, href: url }} />;
};
// Paragraph doubles as a list item when the indent-list plugin has stamped it.
const ParagraphEl = (p: PlateElementProps) => {
    const el = p.element as { listStyleType?: string; indent?: number };
    const isList = !!el.listStyleType;
    return (
        <PlateElement
            {...p}
            as="p"
            className={isList ? 'gesa-p gesa-li' : 'gesa-p'}
            style={
                isList
                    ? { listStyleType: el.listStyleType, marginInlineStart: `${(el.indent ?? 1) * 1.4}em` }
                    : undefined
            }
        />
    );
};

// ---- inline toolbar icons ---------------------------------------------------
const Ico = ({ size = 17, children }: { size?: number; children: React.ReactNode }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {children}
    </svg>
);
const ICONS = {
    undo: <Ico><path d="M3 7v6h6" /><path d="M3 13a9 9 0 1 0 3-7.7L3 8" /></Ico>,
    redo: <Ico><path d="M21 7v6h-6" /><path d="M21 13a9 9 0 1 1-3-7.7L21 8" /></Ico>,
    ai: <Ico size={15}><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" /><path d="M18 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></Ico>,
    caret: <Ico size={14}><path d="M6 9l6 6 6-6" /></Ico>,
    code: <Ico><path d="M8 6l-5 6 5 6" /><path d="M16 6l5 6-5 6" /></Ico>,
    color: <Ico><path d="M12 3l4 9H8l4-9z" /><path d="M5 20h14" /></Ico>,
    highlight: <Ico><path d="M12 3v6" /><path d="M8 9h8l-1 5H9z" /><path d="M7 20h10" /></Ico>,
    alignL: <Ico><path d="M3 6h18" /><path d="M3 12h12" /><path d="M3 18h15" /></Ico>,
    alignC: <Ico><path d="M3 6h18" /><path d="M6 12h12" /><path d="M4 18h16" /></Ico>,
    alignR: <Ico><path d="M3 6h18" /><path d="M9 12h12" /><path d="M6 18h15" /></Ico>,
    ul: <Ico><path d="M8 6h13" /><path d="M8 12h13" /><path d="M8 18h13" /><path d="M3 6h.01" /><path d="M3 12h.01" /><path d="M3 18h.01" /></Ico>,
    ol: <Ico><path d="M10 6h11" /><path d="M10 12h11" /><path d="M10 18h11" /><path d="M4 6h1v4" /><path d="M4 10h2" /><path d="M4 16h2l-2 2h2" /></Ico>,
    quote: <Ico><path d="M6 8h5v6H6z" /><path d="M13 8h5v6h-5z" /></Ico>,
    codeBlock: <Ico><path d="M4 4h16v16H4z" /><path d="M9 9l-2 3 2 3" /><path d="M15 9l2 3-2 3" /></Ico>,
    link: <Ico><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" /></Ico>,
    hr: <Ico><path d="M3 12h18" /></Ico>,
    table: <Ico><path d="M3 4h18v16H3z" /><path d="M3 10h18" /><path d="M9 4v16" /></Ico>,
    emoji: <Ico><circle cx={12} cy={12} r={9} /><path d="M8 14a4 4 0 0 0 8 0" /><path d="M9 9h.01" /><path d="M15 9h.01" /></Ico>,
    image: <Ico><path d="M3 4h18v16H3z" /><circle cx={8.5} cy={9} r={1.5} /><path d="M21 16l-5-5-8 8" /></Ico>,
    more: <Ico><path d="M5 12h.01" /><path d="M12 12h.01" /><path d="M19 12h.01" /></Ico>,
};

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

    const [blockMenuOpen, setBlockMenuOpen] = useState(false);
    const [colorMenuOpen, setColorMenuOpen] = useState(false);
    const [blockLabel, setBlockLabel] = useState('Paragraph');
    const [fontSize, setFontSize] = useState(16);
    const [wordCount, setWordCount] = useState(() => (seedText ? seedText.split(/\s+/).length : 0));
    const [charCount, setCharCount] = useState(() => seedText.length);
    // When the parent controls the saved label, defer to it; else self-manage.
    const [localSave, setLocalSave] = useState('Saved');
    const saveLabel = savedLabel ?? localSave;

    const editor = usePlateEditor({
        plugins: [
            // marks (rendered with Plate defaults: strong/em/u/s/code/mark/span)
            BoldPlugin, ItalicPlugin, UnderlinePlugin, StrikethroughPlugin, CodePlugin, HighlightPlugin,
            FontColorPlugin, FontSizePlugin,
            // blocks
            H1Plugin.withComponent(H1El),
            H2Plugin.withComponent(H2El),
            H3Plugin.withComponent(H3El),
            BlockquotePlugin.withComponent(BlockquoteEl),
            CodeBlockPlugin.withComponent(CodeBlockEl),
            CodeLinePlugin.withComponent(CodeLineEl),
            HorizontalRulePlugin.withComponent(HrEl),
            LinkPlugin.withComponent(LinkEl),
            // structure
            TextAlignPlugin, IndentPlugin, ListPlugin,
            // markdown (de)serialization — used to turn AI output into blocks
            MarkdownPlugin,
        ],
        value: startValue,
        // Paragraph is the default element type — give it our styled component.
        components: { [KEYS.p]: ParagraphEl },
    });

    // Recompute status bar + current-block label from the live editor.
    const updateStatus = useCallback(() => {
        const text = editor.api.string([]);
        const trimmed = text.trim();
        setWordCount(trimmed ? trimmed.split(/\s+/).length : 0);
        setCharCount(trimmed.length);
        const entry = editor.api.block();
        const type = entry ? (entry[0] as { type?: string }).type : undefined;
        if (type && LABEL_BY_TYPE[type]) setBlockLabel(LABEL_BY_TYPE[type]);
        else if (type === KEYS.p) setBlockLabel('Paragraph');
    }, [editor]);

    const onChange = useCallback(
        (opts: { value: Value }) => {
            updateStatus();
            onDocChange?.(opts.value);
            // Only self-manage the saved label when the parent isn't driving it.
            if (savedLabel === undefined) {
                setLocalSave('Saving…');
                if (saveTimer.current) clearTimeout(saveTimer.current);
                saveTimer.current = setTimeout(() => setLocalSave('Saved'), 700);
            }
        },
        [updateStatus, onDocChange, savedLabel],
    );

    // clear the pending "Saved" debounce on unmount
    useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

    const focus = () => editor.tf.focus();
    const toggleMark = (mark: string) => { focus(); editor.tf.toggleMark(mark); };
    const setBlock = (type: string) => { focus(); editor.tf.toggleBlock(type); setBlockMenuOpen(false); updateStatus(); };
    const align = (v: 'left' | 'center' | 'right') => { focus(); editor.tf.textAlign.setNodes(v); };
    const doList = (style: string) => { focus(); toggleList(editor, { listStyleType: style }); updateStatus(); };
    const pickColor = (hex: string) => { focus(); editor.tf.addMark(KEYS.color, hex); setColorMenuOpen(false); };
    const stepFont = (delta: number) => {
        setFontSize((s) => {
            const next = Math.min(72, Math.max(8, s + delta));
            focus();
            editor.tf.addMark(KEYS.fontSize, `${next}px`);
            return next;
        });
    };
    const doLink = () => {
        const url = window.prompt('Link URL', 'https://');
        if (url) { focus(); insertLink(editor, { url }); }
    };
    const doHr = () => { focus(); editor.tf.insertNodes({ type: KEYS.hr, children: [{ text: '' }] } as never); };
    const closeMenus = () => { setBlockMenuOpen(false); setColorMenuOpen(false); setAiOpen(false); };

    // ---- AI menu (Claude via /api/ai/command) -------------------------------
    const savedSel = useRef<typeof editor.selection>(null);
    const savedExpanded = useRef(false);
    const [aiOpen, setAiOpen] = useState(false);
    const [aiBusy, setAiBusy] = useState(false);
    const [aiText, setAiText] = useState('');
    const [aiError, setAiError] = useState<string | null>(null);
    const [aiInstruction, setAiInstruction] = useState('');

    const resetAi = () => { setAiText(''); setAiError(null); setAiBusy(false); setAiInstruction(''); };

    const runAi = async (action: string) => {
        // Capture the selection now — clicking menu buttons can move focus.
        savedSel.current = editor.selection;
        savedExpanded.current = editor.api.isExpanded();
        const editActions = new Set(['improve', 'fix', 'shorter', 'longer', 'custom']);
        // Edit a live selection; otherwise operate on the whole document.
        const text =
            editActions.has(action) && savedExpanded.current && editor.selection
                ? editor.api.string(editor.selection)
                : serializeMd(editor);

        setAiBusy(true);
        setAiError(null);
        setAiText('');
        try {
            const res = await fetch('/api/ai/command', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ action, text, instruction: aiInstruction }),
            });
            if (!res.ok || !res.body) {
                setAiError((await res.text().catch(() => '')) || `Request failed (${res.status})`);
                return;
            }
            const reader = res.body.getReader();
            const dec = new TextDecoder();
            let acc = '';
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                acc += dec.decode(value, { stream: true });
                setAiText(acc);
            }
        } catch (err) {
            setAiError(err instanceof Error ? err.message : 'AI request failed');
        } finally {
            setAiBusy(false);
        }
    };

    const acceptAi = () => {
        const nodes = deserializeMd(editor, aiText);
        editor.tf.focus();
        if (savedSel.current && savedExpanded.current) {
            editor.tf.select(savedSel.current);
            editor.tf.insertFragment(nodes);
        } else {
            // Append as new blocks at the end of the document.
            editor.tf.insertNodes(nodes, { at: [editor.children.length] });
        }
        setAiOpen(false);
        resetAi();
        updateStatus();
    };

    const AI_ACTIONS: { id: string; label: string }[] = [
        { id: 'improve', label: 'Improve writing' },
        { id: 'fix', label: 'Fix spelling & grammar' },
        { id: 'shorter', label: 'Make shorter' },
        { id: 'longer', label: 'Make longer' },
        { id: 'summarize', label: 'Add a summary' },
        { id: 'continue', label: 'Continue writing' },
    ];

    const editorEl = useMemo(
        () => (
            <PlateContent
                className="gesa-doc"
                spellCheck={false}
                placeholder="Start writing your bulletin…"
                style={{ fontSize }}
            />
        ),
        [fontSize],
    );

    return (
        <div className={fill ? 'gesa-editor h-full overflow-hidden' : 'gesa-editor overflow-hidden rounded-lg border border-line shadow-sm'}>
            <style>{SCOPED_CSS}</style>

            <Plate editor={editor} onChange={onChange}>
                <div className="flex flex-col" style={{ height: fill ? '100%' : 'clamp(560px, calc(100vh - 240px), 900px)', background: 'oklch(96% 0.01 90)' }}>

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

                    {/* toolbar */}
                    <div className="flex flex-shrink-0 flex-wrap items-center gap-[5px] px-4 py-2" style={{ background: 'oklch(27% 0.08 258)', borderBottom: '1px solid oklch(20% 0.05 258)' }}>
                        <button onClick={() => { focus(); editor.tf.undo(); }} title="Undo" className="gesa-tb-btn">{ICONS.undo}</button>
                        <button onClick={() => { focus(); editor.tf.redo(); }} title="Redo" className="gesa-tb-btn">{ICONS.redo}</button>

                        <span className="gesa-tb-div" />

                        <div className="relative">
                            <button
                                onClick={() => { setAiOpen((o) => !o); setBlockMenuOpen(false); setColorMenuOpen(false); }}
                                title="Ask AI"
                                className="gesa-ai-btn"
                            >
                                {ICONS.ai} AI
                            </button>
                            {aiOpen && (
                                <div
                                    className="absolute left-0 top-[38px] z-40 p-2"
                                    style={{ background: 'oklch(99% 0.005 85)', border: '1px solid oklch(88% 0.015 85)', borderRadius: 10, boxShadow: '0 12px 34px rgba(20,20,40,0.24)', width: 320, color: 'oklch(28% 0.02 60)' }}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    {aiBusy || aiText || aiError ? (
                                        <div style={{ fontFamily: 'Manrope' }}>
                                            {aiError ? (
                                                <p style={{ margin: '4px 6px 10px', fontSize: 13, color: 'oklch(50% 0.16 25)' }}>{aiError}</p>
                                            ) : (
                                                <div
                                                    className="mb-2 max-h-[240px] overflow-auto whitespace-pre-wrap"
                                                    style={{ padding: '8px 10px', fontSize: 13.5, lineHeight: 1.55, background: 'oklch(97% 0.01 85)', borderRadius: 7, color: 'oklch(30% 0.02 60)' }}
                                                >
                                                    {aiText || 'Thinking…'}
                                                    {aiBusy && <span style={{ opacity: 0.5 }}> ▍</span>}
                                                </div>
                                            )}
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={acceptAi}
                                                    disabled={aiBusy || !aiText}
                                                    className="gesa-ai-btn"
                                                    style={{ height: 30, padding: '0 14px', opacity: aiBusy || !aiText ? 0.5 : 1 }}
                                                >
                                                    Accept
                                                </button>
                                                <button onClick={resetAi} disabled={aiBusy} className="gesa-menu-item" style={{ width: 'auto', padding: '6px 12px', border: '1px solid oklch(88% 0.015 85)', borderRadius: 7, opacity: aiBusy ? 0.5 : 1 }}>
                                                    Discard
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div>
                                            {AI_ACTIONS.map((a) => (
                                                <button key={a.id} onClick={() => runAi(a.id)} className="gesa-menu-item">
                                                    <span style={{ width: 16, color: 'oklch(58% 0.14 85)' }}>{ICONS.ai}</span>{a.label}
                                                </button>
                                            ))}
                                            <div className="mt-1 flex items-center gap-1.5 px-1.5 pt-1.5" style={{ borderTop: '1px solid oklch(92% 0.01 85)' }}>
                                                <input
                                                    value={aiInstruction}
                                                    onChange={(e) => setAiInstruction(e.target.value)}
                                                    onKeyDown={(e) => { if (e.key === 'Enter' && aiInstruction.trim()) runAi('custom'); }}
                                                    placeholder="Tell AI what to do…"
                                                    className="flex-1 outline-none"
                                                    style={{ fontFamily: 'Manrope', fontSize: 13, padding: '7px 9px', borderRadius: 6, border: '1px solid oklch(88% 0.015 85)', background: 'oklch(98% 0.005 85)' }}
                                                />
                                                <button onClick={() => aiInstruction.trim() && runAi('custom')} disabled={!aiInstruction.trim()} className="gesa-ai-btn" style={{ height: 32, padding: '0 12px', opacity: aiInstruction.trim() ? 1 : 0.5 }}>
                                                    Run
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <span className="gesa-tb-div" />

                        {/* block type */}
                        <div className="relative">
                            <button onClick={() => { setBlockMenuOpen((o) => !o); setColorMenuOpen(false); }} className="gesa-block-btn">
                                <span>{blockLabel}</span>{ICONS.caret}
                            </button>
                            {blockMenuOpen && (
                                <div className="absolute left-0 top-[38px] z-30 p-1.5" style={{ background: 'oklch(99% 0.005 85)', border: '1px solid oklch(88% 0.015 85)', borderRadius: 9, boxShadow: '0 12px 34px rgba(30,20,5,0.22)', minWidth: 190 }}>
                                    {BLOCK_TYPES.map((bt) => (
                                        <button key={bt.name} onClick={() => setBlock(bt.type)} className="gesa-menu-item">
                                            <span style={{ width: 22, fontFamily: "'Newsreader',serif", fontWeight: 600, color: 'oklch(45% 0.08 60)', fontSize: bt.size }}>{bt.tag}</span>
                                            {bt.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* font size stepper */}
                        <div className="flex items-center overflow-hidden" style={{ border: '1px solid oklch(37% 0.06 258)', borderRadius: 7 }}>
                            <button onClick={() => stepFont(-1)} className="gesa-step-btn">−</button>
                            <span className="text-center" style={{ width: 34, fontFamily: "'Space Grotesk',sans-serif", fontSize: 13, color: 'oklch(92% 0.01 85)' }}>{fontSize}</span>
                            <button onClick={() => stepFont(1)} className="gesa-step-btn">+</button>
                        </div>

                        <span className="gesa-tb-div" />

                        <button onClick={() => toggleMark(KEYS.bold)} title="Bold" className="gesa-tb-btn"><b style={{ fontFamily: 'Manrope', fontSize: 15 }}>B</b></button>
                        <button onClick={() => toggleMark(KEYS.italic)} title="Italic" className="gesa-tb-btn"><i style={{ fontFamily: 'Newsreader', fontSize: 16 }}>I</i></button>
                        <button onClick={() => toggleMark(KEYS.underline)} title="Underline" className="gesa-tb-btn"><span style={{ textDecoration: 'underline', fontSize: 14 }}>U</span></button>
                        <button onClick={() => toggleMark(KEYS.strikethrough)} title="Strikethrough" className="gesa-tb-btn"><span style={{ textDecoration: 'line-through', fontSize: 14 }}>S</span></button>
                        <button onClick={() => toggleMark(KEYS.code)} title="Inline code" className="gesa-tb-btn">{ICONS.code}</button>

                        {/* color */}
                        <div className="relative">
                            <button onClick={() => { setColorMenuOpen((o) => !o); setBlockMenuOpen(false); }} title="Text color" className="gesa-tb-btn">{ICONS.color}</button>
                            {colorMenuOpen && (
                                <div className="absolute left-0 top-[38px] z-30 grid p-2.5" style={{ background: 'oklch(99% 0.005 85)', border: '1px solid oklch(88% 0.015 85)', borderRadius: 9, boxShadow: '0 12px 34px rgba(30,20,5,0.22)', gridTemplateColumns: 'repeat(6,1fr)', gap: 7 }}>
                                    {SWATCHES.map((hex) => (
                                        <button key={hex} onClick={() => pickColor(hex)} title={hex} className="gesa-swatch" style={{ background: hex }} />
                                    ))}
                                </div>
                            )}
                        </div>
                        <button onClick={() => toggleMark(KEYS.highlight)} title="Highlight" className="gesa-tb-btn">{ICONS.highlight}</button>

                        <span className="gesa-tb-div" />

                        <button onClick={() => align('left')} title="Align left" className="gesa-tb-btn">{ICONS.alignL}</button>
                        <button onClick={() => align('center')} title="Align center" className="gesa-tb-btn">{ICONS.alignC}</button>
                        <button onClick={() => align('right')} title="Align right" className="gesa-tb-btn">{ICONS.alignR}</button>

                        <span className="gesa-tb-div" />

                        <button onClick={() => doList(ListStyleType.Disc)} title="Bulleted list" className="gesa-tb-btn">{ICONS.ul}</button>
                        <button onClick={() => doList(ListStyleType.Decimal)} title="Numbered list" className="gesa-tb-btn">{ICONS.ol}</button>
                        <button onClick={() => setBlock(KEYS.blockquote)} title="Quote" className="gesa-tb-btn">{ICONS.quote}</button>
                        <button onClick={() => { focus(); toggleCodeBlock(editor); updateStatus(); }} title="Code block" className="gesa-tb-btn">{ICONS.codeBlock}</button>

                        <span className="gesa-tb-div" />

                        <button onClick={doLink} title="Link" className="gesa-tb-btn">{ICONS.link}</button>
                        <button onClick={doHr} title="Divider" className="gesa-tb-btn">{ICONS.hr}</button>
                        <button title="Table" className="gesa-tb-btn">{ICONS.table}</button>
                        <button title="Emoji" className="gesa-tb-btn">{ICONS.emoji}</button>
                        <button title="Image" className="gesa-tb-btn">{ICONS.image}</button>
                        <button title="More" className="gesa-tb-btn">{ICONS.more}</button>
                    </div>

                    {/* editor scroll area */}
                    <div onClick={closeMenus} className="flex-1 overflow-auto" style={{ padding: '56px 24px 120px' }}>
                        <div className="mx-auto" style={{ maxWidth: 760 }}>
                            {editorEl}
                        </div>
                    </div>

                    {/* status bar */}
                    <div className="flex flex-shrink-0 items-center gap-5 px-5" style={{ height: 34, background: 'oklch(27% 0.08 258)', borderTop: '1px solid oklch(20% 0.05 258)', fontFamily: 'Manrope', fontSize: 11.5, color: 'oklch(72% 0.02 60)' }}>
                        <span>{wordCount} words</span>
                        <span>{charCount} characters</span>
                        <span className="ml-auto" style={{ fontFamily: "'Space Grotesk',sans-serif", letterSpacing: '0.04em' }}>GESA UENR · Rich Text · Plate</span>
                    </div>
                </div>
            </Plate>
        </div>
    );
}
