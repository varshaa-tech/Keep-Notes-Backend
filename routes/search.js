// routes/search.js
const express = require('express');
const router = express.Router();
const Note = require('../models/note');
const Document = require('../models/document');
const Url = require('../models/Url');
const Reminder = require('../models/reminder');
const authMiddleware = require('../middleware/auth');

router.use(authMiddleware);

// GET /search - Universal search across all user content
router.get('/', async (req, res) => {
  try {
    const { q: query, type, tags, limit = 20, page = 1 } = req.query;
    const userId = req.user.userId;
    
    if (!query || query.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Search query must be at least 2 characters'
      });
    }

    const searchRegex = { $regex: query, $options: 'i' };
    const baseQuery = { 
      userId,
      trashed: false // Don't search in trash
    };

    // Add tag filter if specified
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim());
      baseQuery.tags = { $in: tagArray };
    }

    let searchPromises = [];

    // Search specific type or all types
    if (!type || type === 'note') {
      searchPromises.push(
        Note.find({
          ...baseQuery,
          $or: [
            { title: searchRegex },
            { content: searchRegex },
            { tags: searchRegex }
          ]
        })
        .sort({ updatedAt: -1 })
        .limit(parseInt(limit))
        .then(results => results.map(item => ({ ...item.toObject(), type: 'note' })))
      );
    }

    if (!type || type === 'document') {
      searchPromises.push(
        Document.find({
          ...baseQuery,
          $or: [
            { title: searchRegex },
            { description: searchRegex },
            { originalName: searchRegex },
            { tags: searchRegex }
          ]
        })
        .sort({ updatedAt: -1 })
        .limit(parseInt(limit))
        .then(results => results.map(item => ({ ...item.toObject(), type: 'document' })))
      );
    }

    if (!type || type === 'url') {
      searchPromises.push(
        Url.find({
          ...baseQuery,
          $or: [
            { title: searchRegex },
            { description: searchRegex },
            { url: searchRegex },
            { tags: searchRegex }
          ]
        })
        .sort({ updatedAt: -1 })
        .limit(parseInt(limit))
        .then(results => results.map(item => ({ ...item.toObject(), type: 'url' })))
      );
    }

    if (!type || type === 'reminder') {
      searchPromises.push(
        Reminder.find({
          ...baseQuery,
          $or: [
            { title: searchRegex },
            { description: searchRegex },
            { eventTrigger: searchRegex },
            { tags: searchRegex }
          ]
        })
        .sort({ updatedAt: -1 })
        .limit(parseInt(limit))
        .then(results => results.map(item => ({ ...item.toObject(), type: 'reminder' })))
      );
    }

    const results = await Promise.all(searchPromises);
    const allResults = results.flat()
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, parseInt(limit));

    res.json({
      success: true,
      query,
      results: allResults,
      stats: {
        total: allResults.length,
        notes: allResults.filter(item => item.type === 'note').length,
        documents: allResults.filter(item => item.type === 'document').length,
        urls: allResults.filter(item => item.type === 'url').length,
        reminders: allResults.filter(item => item.type === 'reminder').length
      }
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      success: false,
      message: 'Search failed'
    });
  }
});

module.exports = router;

// ============================================================================
// USER DASHBOARD AND STATISTICS
// ============================================================================
