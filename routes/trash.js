// routes/trash.js - Updated to handle all content types
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Note = require('../models/note');
const Reminder = require('../models/reminder'); // You'll need to create this model
const Document = require('../models/document'); // You'll need to create this model

// GET all trash items (unified view)
router.get('/', async (req, res) => {
  try {
    console.log('TRASH - Getting all trash items');
    
    const [trashedNotes, trashedReminders, trashedDocuments] = await Promise.all([
      Note.find({ trashed: true }).sort({ trashedAt: -1 }),
      Reminder.find({ trashed: true }).sort({ trashedAt: -1 }).catch(() => []), // Fallback if model doesn't exist
      Document.find({ trashed: true }).sort({ trashedAt: -1 }).catch(() => []) // Fallback if model doesn't exist
    ]);

    // Combine all items with type information
    const allItems = [
      ...trashedNotes.map(note => ({
        ...note.toObject(),
        id: note._id.toString(),
        type: 'note',
        itemType: 'Note',
        deletedAt: note.trashedAt
      })),
      ...trashedReminders.map(reminder => ({
        ...reminder.toObject(),
        id: reminder._id.toString(),
        type: 'reminder',
        itemType: 'Reminder',
        deletedAt: reminder.trashedAt
      })),
      ...trashedDocuments.map(document => ({
        ...document.toObject(),
        id: document._id.toString(),
        type: 'document',
        itemType: 'Document',
        deletedAt: document.trashedAt
      }))
    ];

    // Sort by trashedAt descending
    allItems.sort((a, b) => new Date(b.trashedAt) - new Date(a.trashedAt));

    console.log('TRASH - Found total items:', allItems.length);
    res.json(allItems);
  } catch (error) {
    console.error('Error fetching trash items:', error);
    res.status(500).json({ message: 'Failed to fetch trash items' });
  }
});

// GET trash statistics
router.get('/stats', async (req, res) => {
  try {
    const [noteCount, reminderCount, documentCount] = await Promise.all([
      Note.countDocuments({ trashed: true }),
      Reminder.countDocuments({ trashed: true }).catch(() => 0), // Fallback if model doesn't exist
      Document.countDocuments({ trashed: true }).catch(() => 0)  // Fallback if model doesn't exist
    ]);

    const total = noteCount + reminderCount + documentCount;

    // Get oldest trashed item
    const [oldestNote, oldestReminder, oldestDocument] = await Promise.all([
      Note.findOne({ trashed: true }).sort({ trashedAt: 1 }).select('trashedAt').catch(() => null),
      Reminder.findOne({ trashed: true }).sort({ trashedAt: 1 }).select('trashedAt').catch(() => null),
      Document.findOne({ trashed: true }).sort({ trashedAt: 1 }).select('trashedAt').catch(() => null)
    ]);

    const oldestTrashedItems = [oldestNote, oldestReminder, oldestDocument]
      .filter(item => item && item.trashedAt)
      .sort((a, b) => new Date(a.trashedAt) - new Date(b.trashedAt));

    res.json({
      total,
      notes: noteCount,
      reminders: reminderCount,
      documents: documentCount,
      oldestTrashedAt: oldestTrashedItems.length > 0 ? oldestTrashedItems[0].trashedAt : null
    });
  } catch (error) {
    console.error('Error getting trash stats:', error);
    res.status(500).json({ message: 'Failed to get trash statistics' });
  }
});

// DELETE empty entire trash
router.delete('/empty', async (req, res) => {
  try {
    console.log('EMPTY TRASH - Starting operation');
    
    const [noteResult, reminderResult, documentResult] = await Promise.all([
      Note.deleteMany({ trashed: true }),
      Reminder.deleteMany({ trashed: true }).catch(() => ({ deletedCount: 0 })),
      Document.deleteMany({ trashed: true }).catch(() => ({ deletedCount: 0 }))
    ]);

    const totalDeleted = noteResult.deletedCount + reminderResult.deletedCount + documentResult.deletedCount;

    console.log('EMPTY TRASH - Success, total deleted:', totalDeleted);
    
    res.json({ 
      message: `Permanently deleted ${totalDeleted} items from trash`,
      deletedCount: totalDeleted,
      breakdown: {
        notes: noteResult.deletedCount,
        reminders: reminderResult.deletedCount,
        documents: documentResult.deletedCount
      }
    });
  } catch (error) {
    console.error('Error emptying trash:', error);
    res.status(500).json({ message: 'Failed to empty trash' });
  }
});

// POST bulk restore from trash
router.post('/bulk/restore', async (req, res) => {
  try {
    const { items } = req.body;
    
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Items array is required' });
    }

    console.log('BULK RESTORE - Processing items:', items.length);

    const results = {
      restored: 0,
      failed: 0,
      errors: []
    };

    for (const item of items) {
      try {
        const { type, id } = item;
        
        switch (type) {
          case 'note':
            const note = await Note.findOneAndUpdate(
              { _id: id, trashed: true },
              { trashed: false, trashedAt: null, updatedAt: new Date() },
              { new: true }
            );
            if (note) {
              results.restored++;
            } else {
              results.failed++;
              results.errors.push({ type, id, error: 'Note not found or not trashed' });
            }
            break;
          
          case 'reminder':
            const reminder = await Reminder.findOneAndUpdate(
              { _id: id, trashed: true },
              { trashed: false, trashedAt: null, updatedAt: new Date() },
              { new: true }
            ).catch(() => null);
            if (reminder) {
              results.restored++;
            } else {
              results.failed++;
              results.errors.push({ type, id, error: 'Reminder not found or not trashed' });
            }
            break;
            
          case 'document':
            const document = await Document.findOneAndUpdate(
              { _id: id, trashed: true },
              { trashed: false, trashedAt: null, updatedAt: new Date() },
              { new: true }
            ).catch(() => null);
            if (document) {
              results.restored++;
            } else {
              results.failed++;
              results.errors.push({ type, id, error: 'Document not found or not trashed' });
            }
            break;
            
          default:
            results.failed++;
            results.errors.push({ type, id, error: 'Invalid item type' });
        }
      } catch (error) {
        results.failed++;
        results.errors.push({ type: item.type, id: item.id, error: error.message });
      }
    }

    console.log('BULK RESTORE - Results:', results);

    res.json({
      message: `Bulk restore completed. ${results.restored} restored, ${results.failed} failed.`,
      ...results
    });
  } catch (error) {
    console.error('Error in bulk restore:', error);
    res.status(500).json({ message: 'Failed to bulk restore items' });
  }
});

// POST bulk permanent delete
router.post('/bulk/delete', async (req, res) => {
  try {
    const { items } = req.body;
    
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Items array is required' });
    }

    console.log('BULK DELETE - Processing items:', items.length);

    const results = {
      deleted: 0,
      failed: 0,
      errors: []
    };

    for (const item of items) {
      try {
        const { type, id } = item;
        
        switch (type) {
          case 'note':
            const noteResult = await Note.deleteOne({ _id: id, trashed: true });
            if (noteResult.deletedCount > 0) {
              results.deleted++;
            } else {
              results.failed++;
              results.errors.push({ type, id, error: 'Note not found or not trashed' });
            }
            break;
          
          case 'reminder':
            const reminderResult = await Reminder.deleteOne({ _id: id, trashed: true }).catch(() => ({ deletedCount: 0 }));
            if (reminderResult.deletedCount > 0) {
              results.deleted++;
            } else {
              results.failed++;
              results.errors.push({ type, id, error: 'Reminder not found or not trashed' });
            }
            break;
            
          case 'document':
            const documentResult = await Document.deleteOne({ _id: id, trashed: true }).catch(() => ({ deletedCount: 0 }));
            if (documentResult.deletedCount > 0) {
              results.deleted++;
            } else {
              results.failed++;
              results.errors.push({ type, id, error: 'Document not found or not trashed' });
            }
            break;
            
          default:
            results.failed++;
            results.errors.push({ type, id, error: 'Invalid item type' });
        }
      } catch (error) {
        results.failed++;
        results.errors.push({ type: item.type, id: item.id, error: error.message });
      }
    }

    console.log('BULK DELETE - Results:', results);

    res.json({
      message: `Bulk delete completed. ${results.deleted} permanently deleted, ${results.failed} failed.`,
      ...results
    });
  } catch (error) {
    console.error('Error in bulk delete:', error);
    res.status(500).json({ message: 'Failed to bulk delete items' });
  }
});

// Individual item operations
// PUT restore single item
router.put('/:type/:id/restore', async (req, res) => {
  try {
    const { type, id } = req.params;
    
    let Model;
    switch (type) {
      case 'note':
        Model = Note;
        break;
      case 'reminder':
        Model = Reminder;
        break;
      case 'document':
        Model = Document;
        break;
      default:
        return res.status(400).json({ message: 'Invalid item type' });
    }

    const restoredItem = await Model.findOneAndUpdate(
      { _id: id, trashed: true },
      { trashed: false, trashedAt: null, updatedAt: new Date() },
      { new: true }
    ).catch(() => null);

    if (!restoredItem) {
      return res.status(404).json({ message: `${type} not found or not trashed` });
    }

    console.log(`RESTORE - ${type} restored:`, id);
    res.json({
      message: `${type} restored successfully`,
      item: restoredItem
    });
  } catch (error) {
    console.error(`Error restoring ${req.params.type}:`, error);
    res.status(500).json({ message: `Failed to restore ${req.params.type}` });
  }
});

// DELETE permanently delete single item
router.delete('/:type/:id', async (req, res) => {
  try {
    const { type, id } = req.params;
    
    let Model;
    switch (type) {
      case 'note':
        Model = Note;
        break;
      case 'reminder':
        Model = Reminder;
        break;
      case 'document':
        Model = Document;
        break;
      default:
        return res.status(400).json({ message: 'Invalid item type' });
    }

    const deleteResult = await Model.deleteOne({ _id: id, trashed: true }).catch(() => ({ deletedCount: 0 }));

    if (deleteResult.deletedCount === 0) {
      return res.status(404).json({ message: `${type} not found or not trashed` });
    }

    console.log(`PERMANENT DELETE - ${type} deleted:`, id);
    res.json({
      message: `${type} permanently deleted`,
      deletedCount: deleteResult.deletedCount
    });
  } catch (error) {
    console.error(`Error permanently deleting ${req.params.type}:`, error);
    res.status(500).json({ message: `Failed to permanently delete ${req.params.type}` });
  }
});

module.exports = router;