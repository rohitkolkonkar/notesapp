const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(cors());
app.use(express.json());

const DATA_PATH = path.join(__dirname, "notes-data.json");

let folders = [];
let notes = [];

function loadPersisted() {
  try {
    if (!fs.existsSync(DATA_PATH)) return;
    const data = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
    if (Array.isArray(data.notes)) notes = data.notes;
    if (Array.isArray(data.folders)) folders = data.folders;
  } catch (err) {
    console.error("Could not read notes-data.json:", err.message);
    notes = [];
    folders = [];
  }
}

function persist() {
  try {
    fs.writeFileSync(DATA_PATH, JSON.stringify({ notes, folders }, null, 2), "utf8");
  } catch (err) {
    console.error("Could not write notes-data.json:", err.message);
  }
}

function stripHtml(html) {
  if (typeof html !== "string") return "";
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))];
}

function migrateNote(note) {
  let content = note.content;
  if (typeof content !== "string" || !content.trim()) {
    if (note.text && typeof note.text === "string") {
      content = `<p>${escapeHtml(note.text)}</p>`;
    } else {
      content = "<p><br></p>";
    }
  }
  return {
    _id: note._id,
    content,
    tags: normalizeTags(note.tags),
    folderId: note.folderId || null,
    isPinned: Boolean(note.isPinned),
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

app.get("/folders", (req, res) => {
  res.json(folders);
});

app.post("/folders", (req, res) => {
  const name = String(req.body?.name || "").trim();
  if (!name) {
    return res.status(400).json({ message: "Folder name is required." });
  }
  const folder = { _id: uuidv4(), name };
  folders.push(folder);
  persist();
  res.json(folder);
});

app.put("/folders/:id", (req, res) => {
  const idx = folders.findIndex((f) => f._id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ message: "Folder not found." });
  }
  const name = String(req.body?.name || "").trim();
  if (!name) {
    return res.status(400).json({ message: "Folder name is required." });
  }
  folders[idx].name = name;
  persist();
  res.json(folders[idx]);
});

app.delete("/folders/:id", (req, res) => {
  const id = req.params.id;
  const before = folders.length;
  folders = folders.filter((f) => f._id !== id);
  if (folders.length === before) {
    return res.status(404).json({ message: "Folder not found." });
  }
  notes = notes.map((n) => (n.folderId === id ? { ...n, folderId: null } : n));
  persist();
  res.json({ message: "Folder deleted." });
});

app.get("/notes", (req, res) => {
  notes = notes.map(migrateNote);
  res.json(notes);
});

app.post("/notes", (req, res) => {
  const content = typeof req.body?.content === "string" ? req.body.content : "";
  if (!stripHtml(content)) {
    return res.status(400).json({ message: "Note content is required." });
  }
  const tags = normalizeTags(req.body?.tags);
  let folderId = req.body?.folderId || null;
  if (folderId && !folders.some((f) => f._id === folderId)) {
    folderId = null;
  }
  const now = new Date().toISOString();
  const newNote = {
    _id: uuidv4(),
    content,
    tags,
    folderId,
    isPinned: Boolean(req.body?.isPinned),
    createdAt: now,
    updatedAt: now,
  };
  notes.push(newNote);
  persist();
  res.json(newNote);
});

app.put("/notes/:id", (req, res) => {
  const noteIndex = notes.findIndex((note) => note._id === req.params.id);
  if (noteIndex === -1) {
    return res.status(404).json({ message: "Note not found" });
  }

  const body = req.body || {};
  let updated = false;

  if (typeof body.content === "string") {
    if (!stripHtml(body.content)) {
      return res.status(400).json({ message: "Note content cannot be empty." });
    }
    notes[noteIndex].content = body.content;
    updated = true;
  }

  if (Array.isArray(body.tags)) {
    notes[noteIndex].tags = normalizeTags(body.tags);
    updated = true;
  }

  if ("folderId" in body) {
    const fid = body.folderId;
    if (fid === null || fid === undefined || fid === "") {
      notes[noteIndex].folderId = null;
    } else if (folders.some((f) => f._id === fid)) {
      notes[noteIndex].folderId = fid;
    } else {
      return res.status(400).json({ message: "Invalid folder." });
    }
    updated = true;
  }

  if ("isPinned" in body) {
    notes[noteIndex].isPinned = Boolean(body.isPinned);
    updated = true;
  }

  if (!updated) {
    return res.status(400).json({ message: "No updates provided." });
  }

  notes[noteIndex] = migrateNote(notes[noteIndex]);
  notes[noteIndex].updatedAt = new Date().toISOString();
  persist();
  res.json(notes[noteIndex]);
});

app.delete("/notes/clear", (req, res) => {
  notes = [];
  persist();
  res.json({ message: "All notes cleared" });
});

app.delete("/notes/:id", (req, res) => {
  notes = notes.filter((note) => note._id !== req.params.id);
  persist();
  res.json({ message: "Deleted" });
});

loadPersisted();
notes = notes.map(migrateNote);
persist();

app.listen(5000, () => {
  console.log("Server running on port 5000");
  console.log("Data file:", DATA_PATH);
});
