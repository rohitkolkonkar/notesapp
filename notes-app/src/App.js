import { useEffect, useMemo, useState, memo } from "react";
import axios from "axios";
import "./App.css";
import { useTheme } from "./context/ThemeContext";
import { NoteRichEditor } from "./components/NoteRichEditor";
import { parseTagInput, stripHtml, syncTaskListDataChecked } from "./utils/noteUtils";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "/api";

const EMPTY_DOC = "<p></p>";

const NoteHtmlBody = memo(function NoteHtmlBody({ html, noteId, onToggle }) {
  const innerHtml = useMemo(() => syncTaskListDataChecked(html || ""), [html]);

  const handleClick = (e) => {
    if (!onToggle || !noteId) return;
    const label = e.target.closest('label');
    if (label) {
      const li = label.closest('li[data-type="taskItem"]');
      if (li && li.contains(label)) {
        e.preventDefault();
        const allLis = Array.from(e.currentTarget.querySelectorAll('li[data-type="taskItem"]'));
        const index = allLis.indexOf(li);
        if (index > -1) {
          onToggle(noteId, index);
        }
      }
    }
  };

  return <div className="note-body" onClick={handleClick} dangerouslySetInnerHTML={{ __html: innerHtml }} />;
});

function App() {
  const { theme, toggleTheme } = useTheme();
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [newContent, setNewContent] = useState(EMPTY_DOC);
  const [newTags, setNewTags] = useState([]);
  const [newTagInput, setNewTagInput] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState(EMPTY_DOC);
  const [editTags, setEditTags] = useState([]);
  const [editTagInput, setEditTagInput] = useState("");
  const [status, setStatus] = useState({ message: "", type: "info" });
  const [connectionError, setConnectionError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [folderFilter, setFolderFilter] = useState("all");
  const [selectedTag, setSelectedTag] = useState(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");

  const formatDateTime = (dateString) => {
    if (!dateString) return "Time not available";
    const parsedDate = new Date(dateString);
    if (Number.isNaN(parsedDate.getTime())) return "Invalid date";
    return parsedDate.toLocaleString();
  };

  const fetchData = async () => {
    setLoading(true);
    setConnectionError(null);

    let notesLoaded = false;
    try {
      const notesRes = await axios.get(`${API_BASE_URL}/notes`);
      setNotes(Array.isArray(notesRes.data) ? notesRes.data : []);
      notesLoaded = true;
      setStatus({ message: "Notes loaded.", type: "info" });
    } catch {
      setNotes([]);
      setConnectionError(
        `Cannot reach the API at ${API_BASE_URL}. In the project folder run: node Server.js`
      );
      setStatus({ message: "Backend not reachable.", type: "error" });
    }

    try {
      const foldersRes = await axios.get(`${API_BASE_URL}/folders`);
      setFolders(Array.isArray(foldersRes.data) ? foldersRes.data : []);
    } catch {
      if (notesLoaded) {
        setFolders([]);
        setStatus({ message: "Folders could not be loaded (using none).", type: "info" });
      }
    }

    setLoading(false);
  };

  const addNote = async () => {
    if (!stripHtml(newContent)) {
      setStatus({ message: "Enter some note content before adding.", type: "error" });
      return;
    }

    const folderId = folderFilter === "all" ? null : folderFilter;

    try {
      await axios.post(`${API_BASE_URL}/notes`, {
        content: syncTaskListDataChecked(newContent),
        tags: newTags,
        folderId,
      });
      setNewContent(EMPTY_DOC);
      setNewTags([]);
      setNewTagInput("");
      setStatus({ message: "Note added.", type: "success" });
      fetchData();
    } catch (error) {
      const msg =
        error.response?.data?.message || error.message || "Unable to add note. Is the backend running?";
      setStatus({ message: msg, type: "error" });
    }
  };

  const deleteNote = async (id) => {
    try {
      await axios.delete(`${API_BASE_URL}/notes/${id}`);
      setStatus({ message: "Note deleted.", type: "success" });
      fetchData();
    } catch (error) {
      setStatus({ message: "Unable to delete note.", type: "error" });
    }
  };

  const clearAllNotes = async () => {
    if (!window.confirm("Delete all notes? This cannot be undone.")) return;
    try {
      await axios.delete(`${API_BASE_URL}/notes/clear`);
      setStatus({ message: "All notes cleared.", type: "success" });
      fetchData();
    } catch (error) {
      const message = error.response?.data?.message || error.message || "Unable to clear notes.";
      setStatus({ message, type: "error" });
    }
  };

  const togglePin = async (note) => {
    try {
      const newPinnedStatus = !note.isPinned;
      await axios.put(`${API_BASE_URL}/notes/${note._id}`, {
        isPinned: newPinnedStatus,
      });
      setStatus({ message: newPinnedStatus ? "Note pinned." : "Note unpinned.", type: "success" });
      fetchData();
    } catch (error) {
      setStatus({ message: "Unable to pin note.", type: "error" });
    }
  };

  const toggleTask = async (noteId, taskIndex) => {
    const note = notes.find((n) => n._id === noteId);
    if (!note || !note.content) return;

    try {
      const wrapper = document.createElement("div");
      wrapper.innerHTML = note.content;
      const lis = wrapper.querySelectorAll('li[data-type="taskItem"]');
      
      if (lis[taskIndex]) {
        const li = lis[taskIndex];
        const isChecked = li.getAttribute("data-checked") === "true";
        const input = li.querySelector('input[type="checkbox"]');
        
        if (isChecked) {
          li.removeAttribute("data-checked");
          if (input) {
            input.removeAttribute("checked");
            input.checked = false;
          }
        } else {
          li.setAttribute("data-checked", "true");
          if (input) {
            input.setAttribute("checked", "checked");
            input.checked = true;
          }
        }
        
        const newHtml = wrapper.innerHTML;
        setNotes((prev) => prev.map((n) => (n._id === noteId ? { ...n, content: newHtml } : n)));
        
        await axios.put(`${API_BASE_URL}/notes/${noteId}`, {
          content: newHtml,
          tags: note.tags,
        });
      }
    } catch (error) {
      setStatus({ message: "Unable to toggle task.", type: "error" });
      fetchData();
    }
  };

  const startEdit = (note) => {
    setEditingId(note._id);
    setEditContent(note.content || EMPTY_DOC);
    setEditTags(Array.isArray(note.tags) ? [...note.tags] : []);
    setEditTagInput("");
    setStatus({ message: "Edit the note and save changes.", type: "info" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent(EMPTY_DOC);
    setEditTags([]);
    setEditTagInput("");
    setStatus({ message: "Edit cancelled.", type: "info" });
  };

  const saveEdit = async (id) => {
    if (!stripHtml(editContent)) {
      setStatus({ message: "Note content cannot be empty.", type: "error" });
      return;
    }

    try {
      await axios.put(`${API_BASE_URL}/notes/${id}`, {
        content: syncTaskListDataChecked(editContent),
        tags: editTags,
      });
      setEditingId(null);
      setEditContent(EMPTY_DOC);
      setEditTags([]);
      setEditTagInput("");
      setStatus({ message: "Note updated.", type: "success" });
      fetchData();
    } catch (error) {
      setStatus({ message: "Unable to update note.", type: "error" });
    }
  };

  const moveNoteToFolder = async (noteId, folderId) => {
    try {
      await axios.put(`${API_BASE_URL}/notes/${noteId}`, {
        folderId: folderId || null,
      });
      setStatus({ message: "Note moved.", type: "success" });
      fetchData();
    } catch (error) {
      setStatus({ message: "Unable to move note.", type: "error" });
    }
  };

  const createFolder = async () => {
    const name = newFolderName.trim();
    if (!name) {
      setStatus({ message: "Enter a folder name.", type: "error" });
      return;
    }
    try {
      await axios.post(`${API_BASE_URL}/folders`, { name });
      setNewFolderName("");
      setStatus({ message: "Folder created.", type: "success" });
      fetchData();
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || "Unable to create folder.";
      setStatus({ message, type: "error" });
    }
  };

  const submitRenameFolder = async (id) => {
    const name = renameDraft.trim();
    if (!name) {
      setStatus({ message: "Folder name cannot be empty.", type: "error" });
      return;
    }
    try {
      await axios.put(`${API_BASE_URL}/folders/${id}`, { name });
      setRenamingFolderId(null);
      setRenameDraft("");
      setStatus({ message: "Folder renamed.", type: "success" });
      fetchData();
    } catch (error) {
      setStatus({ message: "Unable to rename folder.", type: "error" });
    }
  };

  const deleteFolder = async (id) => {
    if (!window.confirm("Delete this folder? Notes will become unfiled.")) return;
    try {
      await axios.delete(`${API_BASE_URL}/folders/${id}`);
      if (folderFilter === id) setFolderFilter("all");
      setStatus({ message: "Folder deleted.", type: "success" });
      fetchData();
    } catch (error) {
      setStatus({ message: "Unable to delete folder.", type: "error" });
    }
  };

  const appendTags = (raw, setter) => {
    const parsed = parseTagInput(raw);
    if (parsed.length === 0) return;
    setter((prev) => [...new Set([...prev, ...parsed])]);
  };

  const addNewTagFromInput = () => {
    appendTags(newTagInput, setNewTags);
    setNewTagInput("");
  };

  const addEditTagFromInput = () => {
    appendTags(editTagInput, setEditTags);
    setEditTagInput("");
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const uniqueTags = useMemo(() => {
    const set = new Set();
    notes.forEach((n) => (Array.isArray(n.tags) ? n.tags : []).forEach((t) => set.add(t)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const visibleNotes = useMemo(() => {
    let list = notes;

    if (folderFilter !== "all") {
      list = list.filter((n) => n.folderId === folderFilter);
    }

    if (selectedTag) {
      list = list.filter((n) => (n.tags || []).includes(selectedTag));
    }

    const q = searchTerm.toLowerCase().trim();
    if (q) {
      list = list.filter((n) => stripHtml(n.content || "").toLowerCase().includes(q));
    }

    return list.sort((a, b) => {
      if (a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return sortBy === "oldest" ? timeA - timeB : timeB - timeA;
    });
  }, [notes, folderFilter, selectedTag, searchTerm, sortBy]);

  const emptyMessage = connectionError
    ? "Fix the connection below, then click Retry. Notes are saved in notes-data.json on the server once it runs."
    : notes.length === 0
      ? "No notes yet. Type in the editor above and click Add note."
      : "No notes match your folder, tag, or search. Try All notes, clear the tag filter, or clear search.";

  return (
    <div className="app-shell">
      <div className="app-layout">
        <aside className="sidebar" aria-label="Library sidebar">
          <div className="sidebar-brand">Library</div>

          <div className="sidebar-section">
            <div className="sidebar-heading">Folders</div>
            <button
              type="button"
              className={`sidebar-item ${folderFilter === "all" ? "active" : ""}`}
              onClick={() => setFolderFilter("all")}
            >
              All notes
            </button>
            {folders.map((f) =>
              renamingFolderId === f._id ? (
                <div key={f._id} className="folder-rename-row">
                  <input
                    className="sidebar-input"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") submitRenameFolder(f._id);
                    }}
                  />
                  <div className="folder-rename-actions">
                    <button type="button" className="sidebar-mini" onClick={() => submitRenameFolder(f._id)}>
                      Save
                    </button>
                    <button
                      type="button"
                      className="sidebar-mini ghost"
                      onClick={() => {
                        setRenamingFolderId(null);
                        setRenameDraft("");
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div key={f._id} className={`sidebar-item-row ${folderFilter === f._id ? "active" : ""}`}>
                  <button type="button" className="sidebar-item stretch" onClick={() => setFolderFilter(f._id)}>
                    {f.name}
                  </button>
                  <button
                    type="button"
                    className="sidebar-mini"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenamingFolderId(f._id);
                      setRenameDraft(f.name);
                    }}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="sidebar-mini danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteFolder(f._id);
                    }}
                  >
                    Delete
                  </button>
                </div>
              )
            )}
            <div className="new-folder-row">
              <input
                className="sidebar-input"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name"
                onKeyDown={(e) => {
                  if (e.key === "Enter") createFolder();
                }}
              />
              <button type="button" className="sidebar-mini primary" onClick={createFolder}>
                Add
              </button>
            </div>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-heading">Tags</div>
            {uniqueTags.length === 0 ? (
              <p className="sidebar-hint">Tags appear here as you add them to notes.</p>
            ) : (
              <div className="tag-sidebar-list">
                {uniqueTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`tag-sidebar-chip ${selectedTag === tag ? "active" : ""}`}
                    onClick={() => setSelectedTag((t) => (t === tag ? null : tag))}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            {selectedTag && (
              <button type="button" className="sidebar-clear-tag" onClick={() => setSelectedTag(null)}>
                Clear tag filter
              </button>
            )}
          </div>
        </aside>

        <main className="main-area">
          <div className="notes-card">
            <div className="notes-header">
              <div>
                <h1>Notes</h1>
                <p>Organize with folders, tags, and rich text.</p>
                <div className="clock-row">
                  <span className="clock-label">Live Date & Time:</span> {currentTime.toLocaleString()}
                </div>
              </div>
              <div className="notes-meta">
                <button
                  type="button"
                  className="theme-toggle"
                  onClick={toggleTheme}
                  aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  title={theme === "dark" ? "Light mode" : "Dark mode"}
                >
                  <span className="theme-toggle-icon" aria-hidden>
                    {theme === "dark" ? "\u2600" : "\u263D"}
                  </span>
                </button>
                <span>
                  {notes.length} note{notes.length === 1 ? "" : "s"}
                </span>
                <button className="secondary-button" onClick={clearAllNotes} disabled={notes.length === 0}>
                  Clear All
                </button>
              </div>
            </div>

            {connectionError && (
              <div className="connection-banner">
                <p className="connection-text">{connectionError}</p>
                <button type="button" className="secondary-button" onClick={fetchData}>
                  Retry
                </button>
              </div>
            )}

            {status.message && <div className={`status-banner ${status.type}`}>{status.message}</div>}

            <div className="composer-block">
              <div className="field-label">New note</div>
              <NoteRichEditor
                value={newContent}
                onChange={setNewContent}
                placeholder="Write something… Use bold, lists, or checklists."
              />
              <div className="tag-editor-row">
                <div className="tag-chips-editor">
                  {newTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="tag-chip removable"
                      onClick={() => setNewTags((p) => p.filter((x) => x !== tag))}
                    >
                      {tag}{" "}
                      <span className="chip-x">×</span>
                    </button>
                  ))}
                </div>
                <div className="tag-input-wrap">
                  <input
                    className="note-input tag-input"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addNewTagFromInput();
                      }
                    }}
                    placeholder="Add tags (comma or Enter)"
                  />
                  <button type="button" className="sidebar-mini primary" onClick={addNewTagFromInput}>
                    Add tag
                  </button>
                </div>
              </div>
              <div className="composer-actions">
                <button className="add-button" type="button" onClick={addNote}>
                  Add note
                </button>
              </div>
            </div>

            <div className="tools-row">
              <input
                className="note-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search notes (plain text)…"
              />
              <select className="sort-select" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
                <option value="all">All folders</option>
                {folders.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <select className="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>

            {loading ? (
              <div className="empty-state">Loading notes…</div>
            ) : visibleNotes.length === 0 ? (
              <div className="empty-state">
                <p>{emptyMessage}</p>
                {!connectionError && notes.length > 0 && (
                  <button
                    type="button"
                    className="secondary-button empty-reset-filters"
                    onClick={() => {
                      setFolderFilter("all");
                      setSelectedTag(null);
                      setSearchTerm("");
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <ul className="note-list">
                {visibleNotes.map((note) => (
                  <li className={`note-item ${editingId === note._id ? "editing" : ""}`} key={note._id}>
                    {editingId === note._id ? (
                      <div className="edit-panel">
                        <NoteRichEditor value={editContent} onChange={setEditContent} placeholder="Edit note…" />
                        <div className="tag-editor-row">
                          <div className="tag-chips-editor">
                            {editTags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                className="tag-chip removable"
                                onClick={() => setEditTags((p) => p.filter((x) => x !== tag))}
                              >
                                {tag}{" "}
                                <span className="chip-x">×</span>
                              </button>
                            ))}
                          </div>
                          <div className="tag-input-wrap">
                            <input
                              className="note-input tag-input"
                              value={editTagInput}
                              onChange={(e) => setEditTagInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addEditTagFromInput();
                                }
                              }}
                              placeholder="Add tags (comma or Enter)"
                            />
                            <button type="button" className="sidebar-mini primary" onClick={addEditTagFromInput}>
                              Add tag
                            </button>
                          </div>
                        </div>
                        <div className="edit-actions">
                          <button className="save-button" type="button" onClick={() => saveEdit(note._id)}>
                            Save
                          </button>
                          <button className="cancel-button" type="button" onClick={cancelEdit}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="note-main">
                          <NoteHtmlBody html={note.content} noteId={note._id} onToggle={toggleTask} />
                          {(note.tags || []).length > 0 && (
                            <div className="note-tags">
                              {(note.tags || []).map((tag) => (
                                <span key={tag} className="tag-chip static">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                          <small className="note-meta-line">Added: {formatDateTime(note.createdAt)}</small>
                          <div className="move-row">
                            <label className="move-label" htmlFor={`folder-move-${note._id}`}>
                              Move to folder
                            </label>
                            <select
                              id={`folder-move-${note._id}`}
                              className="folder-move-select"
                              value={note.folderId || ""}
                              onChange={(e) => moveNoteToFolder(note._id, e.target.value)}
                            >
                              <option value="">No folder</option>
                              {folders.map((f) => (
                                <option key={f._id} value={f._id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="item-actions">
                          <button className="pin-button" type="button" onClick={() => togglePin(note)}>
                            {note.isPinned ? "Unpin" : "Pin"}
                          </button>
                          <button className="edit-button" type="button" onClick={() => startEdit(note)}>
                            Edit
                          </button>
                          <button className="delete-button" type="button" onClick={() => deleteNote(note._id)}>
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
