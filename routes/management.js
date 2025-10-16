
// routes/management.js
const express = require('express');
const router = express.Router();
const Note = require('../models/note');
const Document = require('../models/document');
const Url = require('../models/Url');
const Reminder = require('../models/reminder');
const authMiddleware = require('../middleware/auth');

router.use(authMiddleware);

// GET /management/trash - Get all trashed items
router.get('/trash', async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const [notes, documents, urls, reminders] = await Promise.all([
      Note.find({ userId, trashed: true }).sort({ trashedAt: -1 }),
      Document.find({ userId, trashed: true }).sort({ trashedAt: -1 }),
      Url.find({ userId, trashed: true }).sort({ trashedAt: -1 }),
      Reminder.find({ userId, trashed: true }).sort({ trashedAt: -1 })
    ]);

    const trashItems = [
      ...notes.map(item => ({ ...item.toObject(), type: 'note' })),
      ...documents.map(item => ({ ...item.toObject(), type: 'document' })),
      ...urls.map(item => ({ ...item.toObject(), type: 'url' })),
      ...reminders.map(item => ({ ...item.toObject(), type: 'reminder' }))
    ].sort((a, b) => new Date(b.trashedAt) - new Date(a.trashedAt));

    res.json({
      success: true,
      items: trashItems,
      stats: {
        total: trashItems.length,
        notes: notes.length,
        documents: documents.length,
        urls: urls.length,
        reminders: reminders.length
      }
    });
  } catch (error) {
    console.error('Get trash error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch trash items'
    });
  }
});

// GET /management/archive - Get all archived items
router.get('/archive', async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const [notes, documents, urls, reminders] = await Promise.all([
      Note.find({ userId, archived: true, trashed: false }).sort({ updatedAt: -1 }),
      Document.find({ userId, archived: true, trashed: false }).sort({ updatedAt: -1 }),
      Url.find({ userId, archived: true, trashed: false }).sort({ updatedAt: -1 }),
      Reminder.find({ userId, archived: true, trashed: false }).sort({ updatedAt: -1 })
    ]);

    const archiveItems = [
      ...notes.map(item => ({ ...item.toObject(), type: 'note' })),
      ...documents.map(item => ({ ...item.toObject(), type: 'document' })),
      ...urls.map(item => ({ ...item.toObject(), type: 'url' })),
      ...reminders.map(item => ({ ...item.toObject(), type: 'reminder' }))
    ].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    res.json({
      success: true,
      items: archiveItems,
      stats: {
        total: archiveItems.length,
        notes: notes.length,
        documents: documents.length,
        urls: urls.length,
        reminders: reminders.length
      }
    });
  } catch (error) {
    console.error('Get archive error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch archive items'
    });
  }
});

// DELETE /management/trash/empty - Empty entire trash
router.delete('/trash/empty', async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const results = await Promise.all([
      Note.deleteMany({ userId, trashed: true }),
      Document.deleteMany({ userId, trashed: true }),
      Url.deleteMany({ userId, trashed: true }),
      Reminder.deleteMany({ userId, trashed: true })
    ]);

    const totalDeleted = results.reduce((sum, result) => sum + result.deletedCount, 0);

    res.json({
      success: true,
      message: `${totalDeleted} items permanently deleted`,
      deletedCounts: {
        notes: results[0].deletedCount,
        documents: results[1].deletedCount,
        urls: results[2].deletedCount,
        reminders: results[3].deletedCount,
        total: totalDeleted
      }
    });
  } catch (error) {
    console.error('Empty trash error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to empty trash'
    });
  }
});

// POST /management/bulk/restore - Bulk restore from trash
router.post('/bulk/restore', async (req, res) => {
  try {
    const { items } = req.body; // [{ type: 'note', id: '...' }, ...]
    const userId = req.user.userId;
    
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Items array is required'
      });
    }

    const results = {
      restored: 0,
      failed: 0,
      errors: []
    };

    for (const item of items) {
      try {
        let Model;
        switch (item.type) {
          case 'note': Model = Note; break;
          case 'document': Model = Document; break;
          case 'url': Model = Url; break;
          case 'reminder': Model = Reminder; break;
          default:
            results.failed++;
            results.errors.push(`Unknown item type: ${item.type}`);
            continue;
        }

        const result = await Model.updateOne(
          { _id: item.id, userId, trashed: true },
          { trashed: false, trashedAt: null }
        );

        if (result.matchedCount > 0) {
          results.restored++;
        } else {
          results.failed++;
          results.errors.push(`${item.type} not found: ${item.id}`);
        }
      } catch (error) {
        results.failed++;
        results.errors.push(`Error restoring ${item.type} ${item.id}: ${error.message}`);
      }
    }

    res.json({
      success: true,
      message: `Restored ${results.restored} items, ${results.failed} failed`,
      results
    });
  } catch (error) {
    console.error('Bulk restore error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to restore items'
    });
  }
});

module.exports = router;

// ============================================================================
// SEARCH FUNCTIONALITY WITH USER ISOLATION
// ============================================================================
