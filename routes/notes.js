// routes/notes.js - UPDATED WITH DEBUG TRASH ROUTE
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Note = require('../models/note');

// Helper function to ensure todos have unique IDs
const ensureUniqueIds = (todos) => {
  if (!Array.isArray(todos)) return [];
  
  const seenIds = new Set();
  return todos.map((todo, index) => {
    if (!todo.id || seenIds.has(todo.id)) {
      const newId = `todo_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`;
      return {
        ...todo,
        id: newId,
        text: todo.text || '',
        checked: Boolean(todo.checked)
      };
    }
    
    seenIds.add(todo.id);
    return {
      ...todo,
      text: todo.text || '',
      checked: Boolean(todo.checked)
    };
  });
};

// GET notes with status filtering
router.get('/', async (req, res) => {
  try {
    const { status } = req.query;
    let query = {};
    
    switch (status) {
      case 'trashed':
        query.trashed = true;
        break;
      case 'archived':
        query.archived = true;
        query.$or = [{ trashed: { $exists: false } }, { trashed: false }];
        break;
      case 'active':
      default:
        query.$or = [{ trashed: { $exists: false } }, { trashed: false }];
        query.$and = [{ $or: [{ archived: { $exists: false } }, { archived: false }] }];
        break;
    }
    
    const sortOrder = status === 'trashed' ? { trashedAt: -1 } : { updatedAt: -1 };
    const notes = await Note.find(query).sort(sortOrder);
    
    const notesWithId = notes.map(note => ({
      ...note.toObject(),
      id: note._id.toString(),
      deletedAt: note.trashedAt
    }));
    
    res.json(notesWithId);
  } catch (error) {
    console.error('Error fetching notes:', error);
    res.status(500).json({ message: 'Failed to fetch notes' });
  }
});

// GET trashed notes (backward compatibility)
router.get('/trash', async (req, res) => {
  try {
    const trashedNotes = await Note.find({ trashed: true }).sort({ trashedAt: -1 });
    
    const notesWithId = trashedNotes.map(note => ({
      ...note.toObject(),
      id: note._id.toString(),
      deletedAt: note.trashedAt
    }));
    
    res.json(notesWithId);
  } catch (error) {
    console.error('Error fetching trashed notes:', error);
    res.status(500).json({ message: 'Failed to fetch trashed notes' });
  }
});

// POST create new note
router.post('/', async (req, res) => {
  try {
    const { title, content, isChecklist, todos, color, pinned, archived, tags, reminderDate, reminderTime } = req.body;

    const processedTodos = ensureUniqueIds(todos);

    const noteData = {
      title: title || 'Untitled',
      content: content || '',
      isChecklist: isChecklist || false,
      todos: processedTodos,
      color: color || '#ffffff',
      pinned: pinned || false,
      archived: archived || false,
      tags: tags || [],
      reminderDate: reminderDate || '',
      reminderTime: reminderTime || '',
      trashed: false,
    };

    const note = new Note(noteData);
    const savedNote = await note.save();
    
    const noteWithId = {
      ...savedNote.toObject(),
      id: savedNote._id.toString()
    };
    
    res.status(201).json(noteWithId);
  } catch (error) {
    console.error('Error creating note:', error);
    res.status(400).json({ message: error.message });
  }
});

// PUT update note
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Valid note ID is required' });
    }
    
    const updateData = { ...req.body };
    delete updateData.userId;
    delete updateData.id;
    delete updateData._id;

    if (updateData.trashed === true) {
      updateData.trashedAt = new Date();
    }
    
    if (updateData.trashed === false) {
      updateData.trashedAt = null;
    }

    if (updateData.todos) {
      updateData.todos = ensureUniqueIds(updateData.todos);
    }

    const note = await Note.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }
    
    const noteWithId = {
      ...note.toObject(),
      id: note._id.toString()
    };

    res.json(noteWithId);
  } catch (error) {
    console.error('Error updating note:', error);
    res.status(400).json({ message: error.message });
  }
});

// PUT move note to trash (UPDATED WITH DEBUG)
router.put('/:id/trash', async (req, res) => {
  try {
    const { id } = req.params;
    
    console.log('🔍 TRASH DEBUG - Received ID:', id);
    console.log('🔍 TRASH DEBUG - ID type:', typeof id);
    console.log('🔍 TRASH DEBUG - Request timestamp:', new Date().toISOString());
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      console.log('❌ TRASH DEBUG - Invalid ID');
      return res.status(400).json({ message: 'Valid note ID is required' });
    }

    // First, let's see what's actually in the database
    const allNotesForId = await Note.find({ _id: id });
    console.log('🔍 TRASH DEBUG - All notes found with this ID:', JSON.stringify(allNotesForId, null, 2));
    
    if (allNotesForId.length === 0) {
      console.log('❌ TRASH DEBUG - No note found with ID:', id);
      return res.status(404).json({ message: 'Note not found' });
    }

    const existingNote = allNotesForId[0];
    console.log('🔍 TRASH DEBUG - Existing note trashed status:', existingNote.trashed);
    console.log('🔍 TRASH DEBUG - Existing note trashedAt:', existingNote.trashedAt);

    // If already trashed, return it
    if (existingNote.trashed === true) {
      console.log('✅ TRASH DEBUG - Note already trashed, returning existing');
      const noteWithId = {
        ...existingNote.toObject(),
        id: existingNote._id.toString(),
        deletedAt: existingNote.trashedAt
      };
      return res.json(noteWithId);
    }

    // Try to move to trash
    console.log('🔄 TRASH DEBUG - Moving note to trash');
    const updatedNote = await Note.findByIdAndUpdate(
      id,
      {
        $set: {
          trashed: true,
          trashedAt: new Date(),
          updatedAt: new Date()
        }
      },
      { new: true, upsert: false }
    );

    if (!updatedNote) {
      console.log('❌ TRASH DEBUG - Update failed, note not found');
      return res.status(404).json({ message: 'Failed to update note' });
    }

    console.log('✅ TRASH DEBUG - Successfully moved to trash');
    console.log('🔍 TRASH DEBUG - Updated note:', JSON.stringify(updatedNote, null, 2));
    
    const noteWithId = {
      ...updatedNote.toObject(),
      id: updatedNote._id.toString(),
      deletedAt: updatedNote.trashedAt
    };
    
    res.json(noteWithId);
    
  } catch (error) {
    console.error('❌ TRASH DEBUG - Error:', error);
    console.error('❌ TRASH DEBUG - Error stack:', error.stack);
    res.status(500).json({ 
      message: 'Failed to move note to trash',
      error: error.message,
      debug: true
    });
  }
});

// PUT restore note from trash
router.put('/:id/restore', async (req, res) => {
  try {
    const { id } = req.params;
    
    console.log('RESTORE - Received ID:', id);
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Valid note ID is required' });
    }

    const note = await Note.findOneAndUpdate(
      { _id: id, trashed: true },
      {
        trashed: false,
        trashedAt: null,
        updatedAt: new Date()
      },
      { new: true }
    );

    if (!note) {
      return res.status(404).json({ message: 'Trashed note not found' });
    }

    console.log('RESTORE - Success for ID:', id);
    
    const noteWithId = {
      ...note.toObject(),
      id: note._id.toString()
    };

    res.json(noteWithId);
  } catch (error) {
    console.error('Error restoring note:', error);
    res.status(500).json({ message: 'Failed to restore note' });
  }
});

// PUT archive note
router.put('/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Valid note ID is required' });
    }

    const note = await Note.findByIdAndUpdate(
      id,
      {
        archived: true,
        updatedAt: new Date()
      },
      { new: true }
    );

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }
    
    const noteWithId = {
      ...note.toObject(),
      id: note._id.toString()
    };
    
    res.json(noteWithId);
    
  } catch (error) {
    console.error('Error archiving note:', error);
    res.status(500).json({ message: 'Failed to archive note' });
  }
});

// PUT unarchive note
router.put('/:id/unarchive', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Valid note ID is required' });
    }

    const note = await Note.findByIdAndUpdate(
      id,
      {
        archived: false,
        updatedAt: new Date()
      },
      { new: true }
    );

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }
    
    const noteWithId = {
      ...note.toObject(),
      id: note._id.toString()
    };
    
    res.json(noteWithId);
    
  } catch (error) {
    console.error('Error unarchiving note:', error);
    res.status(500).json({ message: 'Failed to unarchive note' });
  }
});

// DELETE note (moves to trash by default, permanent with ?permanent=true)
// Fixed DELETE route in routes/notes.js

// DELETE note (moves to trash by default, permanent with ?permanent=true)
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { permanent } = req.query;
    
    console.log('DELETE ROUTE - Received:', { id, permanent, timestamp: new Date().toISOString() });
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      console.log('DELETE ROUTE - Invalid ID');
      return res.status(400).json({ message: 'Valid note ID is required' });
    }
    
    if (permanent === 'true') {
      // Permanent deletion - only from trash
      console.log('DELETE ROUTE - Permanent deletion requested');
      
      const note = await Note.findOneAndDelete({ _id: id, trashed: true });
      
      if (!note) {
        console.log('DELETE ROUTE - Trashed note not found for permanent deletion');
        return res.status(404).json({ message: 'Trashed note not found' });
      }
      
      console.log('DELETE ROUTE - Permanent deletion successful');
      return res.status(204).send();
      
    } else {
      // Move to trash (soft delete)
      console.log('DELETE ROUTE - Moving to trash');
      
      const note = await Note.findById(id);
      
      if (!note) {
        console.log('DELETE ROUTE - Note not found');
        return res.status(404).json({ message: 'Note not found' });
      }

      // If already trashed, return it as-is
      if (note.trashed) {
        console.log('DELETE ROUTE - Note already trashed');
        const noteWithId = {
          ...note.toObject(),
          id: note._id.toString(),
          deletedAt: note.trashedAt
        };
        return res.json(noteWithId);
      }

      // Move to trash
      const updatedNote = await Note.findByIdAndUpdate(
        id,
        {
          trashed: true,
          trashedAt: new Date(),
          updatedAt: new Date()
        },
        { new: true }
      );

      if (!updatedNote) {
        console.log('DELETE ROUTE - Failed to update note');
        return res.status(500).json({ message: 'Failed to move note to trash' });
      }

      console.log('DELETE ROUTE - Successfully moved to trash');
      
      const noteWithId = {
        ...updatedNote.toObject(),
        id: updatedNote._id.toString(),
        deletedAt: updatedNote.trashedAt
      };
      
      return res.json(noteWithId);
    }
    
  } catch (error) {
    console.error('DELETE ROUTE - Error:', error);
    res.status(500).json({ 
      message: 'Failed to process delete request',
      error: error.message 
    });
  }
});
// Add this temporary debug route to your routes/notes.js

// Enhanced debug route - add this to routes/notes.js
router.get('/debug/detailed', async (req, res) => {
  try {
    const allNotes = await Note.find({}).sort({ updatedAt: -1 });
    
    const analysis = {
      total: allNotes.length,
      trashed: 0,
      active: 0,
      archived: 0,
      inconsistent: [],
      notes: []
    };
    
    allNotes.forEach(note => {
      const noteData = {
        id: note._id.toString(),
        title: note.title,
        trashed: note.trashed,
        trashedAt: note.trashedAt,
        archived: note.archived,
        updatedAt: note.updatedAt
      };
      
      // Count and check for inconsistencies
      if (note.trashed) {
        analysis.trashed++;
        if (!note.trashedAt) {
          analysis.inconsistent.push(`Note ${note._id} is trashed but has no trashedAt date`);
        }
      } else if (note.archived) {
        analysis.archived++;
      } else {
        analysis.active++;
      }
      
      analysis.notes.push(noteData);
    });
    
    // Test query for trashed notes
    const trashedQuery = await Note.find({ trashed: true });
    analysis.trashedQueryResults = trashedQuery.length;
    
    res.json(analysis);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
// DELETE permanently delete note from trash (backward compatibility)
router.delete('/:id/permanent', async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Valid note ID is required' });
    }
    
    const note = await Note.findOneAndDelete({ _id: id, trashed: true });
    
    if (!note) {
      return res.status(404).json({ message: 'Trashed note not found' });
    }

    res.status(204).send();
  } catch (error) {
    console.error('Error permanently deleting note:', error);
    res.status(500).json({ message: 'Failed to permanently delete note' });
  }
});

module.exports = router;