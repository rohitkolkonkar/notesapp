import { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";

export function NoteRichEditor({ value, onChange, placeholder, className = "" }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: placeholder || "" }),
    ],
    content: value || "<p></p>",
    editorProps: {
      attributes: {
        class: "tiptap-editor-inner",
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const incoming = value || "";
    const current = editor.getHTML();
    if (incoming === current) return;
    editor.commands.setContent(incoming, { emitUpdate: false });
  }, [value, editor]);

  if (!editor) {
    return null;
  }

  return (
    <div className={`note-tiptap ${className}`.trim()}>
      <div className="tiptap-toolbar" role="toolbar" aria-label="Text formatting">
        <button
          type="button"
          className={`tiptap-bar-btn ${editor.isActive("bold") ? "is-active" : ""}`}
          onClick={() => editor.chain().focus().toggleBold().run()}
          disabled={!editor.can().toggleBold()}
          aria-pressed={editor.isActive("bold")}
        >
          Bold
        </button>
        <button
          type="button"
          className={`tiptap-bar-btn ${editor.isActive("italic") ? "is-active" : ""}`}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          disabled={!editor.can().toggleItalic()}
          aria-pressed={editor.isActive("italic")}
        >
          Italic
        </button>
        <button
          type="button"
          className={`tiptap-bar-btn ${editor.isActive("bulletList") ? "is-active" : ""}`}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          aria-pressed={editor.isActive("bulletList")}
        >
          Bullets
        </button>
        <button
          type="button"
          className={`tiptap-bar-btn ${editor.isActive("orderedList") ? "is-active" : ""}`}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          aria-pressed={editor.isActive("orderedList")}
        >
          Numbered
        </button>
        <button
          type="button"
          className={`tiptap-bar-btn ${editor.isActive("taskList") ? "is-active" : ""}`}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          aria-pressed={editor.isActive("taskList")}
        >
          Checklist
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
