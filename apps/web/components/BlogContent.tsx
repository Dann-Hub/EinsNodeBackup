import { createSlateEditor, type Value } from 'platejs';
import { BaseEditorKit } from '@/components/editor/editor-base-kit';
import { EditorStatic } from '@/components/ui/editor-static';

// Public renderer for a BlogPost's Plate document (the JSON stored in
// BlogPost.content). Server-rendered via platejs/static with the same base
// plugin kit the admin editor uses, so every node type an admin can insert
// (headings, lists, media, tables, callouts, …) renders on the public page.
export default function BlogContent({ content }: { content: Value }) {
  const editor = createSlateEditor({
    plugins: BaseEditorKit,
    value: content,
  });

  return (
    <div className="blog-content text-lg leading-[1.8]" style={{ color: '#463F37' }}>
      <EditorStatic editor={editor} variant="none" />
      {/* Blend the editor's output with the public design system: Spectral
          headings/quotes, gold rule on blockquotes, comfortable spacing. */}
      <style>{`
        .blog-content h1, .blog-content h2, .blog-content h3 {
          font-family: var(--font-display-active), Georgia, serif;
          font-weight: 600;
          color: #211B15;
          line-height: 1.2;
          margin: 44px 0 18px;
        }
        .blog-content h1 { font-size: 32px; }
        .blog-content h2 { font-size: 28px; }
        .blog-content h3 { font-size: 23px; }
        .blog-content p { margin: 0 0 26px; }
        .blog-content blockquote {
          font-family: var(--font-display-active), Georgia, serif;
          font-size: 20px;
          font-style: italic;
          line-height: 1.5;
          color: #3A332C;
          margin: 36px 0;
          padding: 22px 28px;
          border-left: 4px solid #C29A3B;
          background: #F7F3EA;
          border-radius: 0 12px 12px 0;
        }
        .blog-content img { border-radius: 12px; max-width: 100%; }
        .blog-content a { color: #6E1423; text-decoration: underline; }
        .blog-content ul, .blog-content ol { margin: 0 0 26px; padding-left: 22px; }
        .blog-content li { margin-bottom: 10px; }
      `}</style>
    </div>
  );
}
