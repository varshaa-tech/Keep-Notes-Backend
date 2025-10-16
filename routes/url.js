// routes/urls.js
const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const authMiddleware = require('../middleware/auth');
const URL = require('../models/Url');
const router = express.Router();

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Helper function to extract metadata from URL
async function extractUrlMetadata(url) {
  try {
    const response = await axios.get(url, {
      timeout: 10000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      }
    });
    
    const $ = cheerio.load(response.data);
    
    const title = $('meta[property="og:title"]').attr('content') || 
                  $('meta[name="twitter:title"]').attr('content') || 
                  $('title').text() || 
                  url;
    
    const description = $('meta[property="og:description"]').attr('content') || 
                       $('meta[name="description"]').attr('content') || 
                       $('meta[name="twitter:description"]').attr('content') || 
                       '';
    
    const siteName = $('meta[property="og:site_name"]').attr('content') || '';
    const author = $('meta[name="author"]').attr('content') || '';
    const ogImage = $('meta[property="og:image"]').attr('content') || '';
    const twitterImage = $('meta[name="twitter:image"]').attr('content') || '';
    const keywords = $('meta[name="keywords"]').attr('content')?.split(',').map(k => k.trim()) || [];
    
    // Try to get favicon
    let favicon = $('link[rel="icon"]').attr('href') || 
                  $('link[rel="shortcut icon"]').attr('href') ||
                  $('link[rel="apple-touch-icon"]').attr('href');
    
    if (favicon && !favicon.startsWith('http')) {
      const urlObj = new URL(url);
      favicon = urlObj.origin + (favicon.startsWith('/') ? favicon : '/' + favicon);
    }
    
    return {
      title: title.trim(),
      description: description.trim(),
      favicon,
      metadata: {
        siteName,
        author,
        ogImage,
        twitterImage,
        keywords
      }
    };
  } catch (error) {
    console.error('Error extracting metadata:', error.message);
    return {
      title: url,
      description: '',
      favicon: null,
      metadata: {}
    };
  }
}

// @route   GET /urls
// @desc    Get all URLs for authenticated user
// @access  Private
router.get('/', async (req, res) => {
  try {
    const { 
      status = 'active',
      search, 
      tags, 
      category,
      folder,
      priority,
      readStatus,
      page = 1, 
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    // Build query for the authenticated user
    let query = { userId: req.user.userId };
    
    // Filter by status
    switch (status) {
      case 'active':
        query = { ...query, trashed: false, archived: false };
        break;
      case 'archived':
        query = { ...query, archived: true, trashed: false };
        break;
      case 'trashed':
        query = { ...query, trashed: true };
        break;
      case 'pinned':
        query = { ...query, isPinned: true, trashed: false };
        break;
      case 'unread':
        query = { ...query, readStatus: 'unread', trashed: false };
        break;
      default:
        query = { ...query, trashed: false };
    }
    
    // Apply additional filters
    if (category) query.category = category;
    if (folder) query.folder = folder;
    if (priority) query.priority = priority;
    if (readStatus) query.readStatus = readStatus;
    if (tags) query.tags = { $in: tags.split(',').map(tag => tag.trim()) };
    if (search) query.$text = { $search: search };
    
    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    // Sort
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const urls = await URL.find(query)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const total = await URL.countDocuments(query);

    res.json({
      success: true,
      urls,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
        total,
        hasNext: skip + parseInt(limit) < total,
        hasPrev: parseInt(page) > 1
      }
    });
  } catch (error) {
    console.error('Error fetching URLs:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching URLs',
      error: error.message
    });
  }
});

// @route   GET /urls/:id
// @desc    Get single URL
// @access  Private
router.get('/:id', async (req, res) => {
  try {
    const url = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId,
      trashed: false
    });
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    res.json({
      success: true,
      url
    });
  } catch (error) {
    console.error('Error fetching URL:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching URL',
      error: error.message
    });
  }
});

// @route   POST /urls
// @desc    Create new URL
// @access  Private
router.post('/', async (req, res) => {
  try {
    const { url, title, description, tags, category, folder, priority, notes, color } = req.body;
    
    if (!url) {
      return res.status(400).json({
        success: false,
        message: 'URL is required'
      });
    }

    // Check if URL already exists for this user
    const existingUrl = await URL.findOne({ 
      url, 
      userId: req.user.userId,
      trashed: false 
    });
    
    if (existingUrl) {
      return res.status(409).json({
        success: false,
        message: 'URL already exists in your collection'
      });
    }

    // Extract metadata if not provided
    let metadata = { title: title || url, description: description || '', favicon: null };
    
    if (!title || !description) {
      try {
        const extractedMetadata = await extractUrlMetadata(url);
        metadata = {
          title: title || extractedMetadata.title,
          description: description || extractedMetadata.description,
          favicon: extractedMetadata.favicon,
          metadata: extractedMetadata.metadata
        };
      } catch (error) {
        console.error('Failed to extract metadata:', error);
      }
    }

    const newUrl = new URL({
      title: metadata.title,
      url,
      description: metadata.description,
      tags: tags || [],
      category: category || 'bookmark',
      folder: folder || 'default',
      priority: priority || 'medium',
      notes: notes || '',
      color: color || '#3b82f6',
      favicon: metadata.favicon,
      metadata: metadata.metadata || {},
      userId: req.user.userId
    });

    await newUrl.save();
    
    res.status(201).json({
      success: true,
      message: 'URL created successfully',
      url: newUrl
    });
  } catch (error) {
    console.error('Error creating URL:', error);
    
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'URL already exists in your collection'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error creating URL',
      error: error.message
    });
  }
});

// @route   PUT /urls/:id
// @desc    Update URL
// @access  Private
router.put('/:id', async (req, res) => {
  try {
    const { title, url, description, tags, category, folder, priority, notes, color } = req.body;
    
    if (!title || !url) {
      return res.status(400).json({
        success: false,
        message: 'Title and URL are required'
      });
    }

    const existingUrl = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId
    });
    
    if (!existingUrl) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }

    const updatedUrl = await URL.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.userId },
      { 
        title, 
        url, 
        description, 
        tags, 
        category, 
        folder, 
        priority, 
        notes,
        color
      },
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: 'URL updated successfully',
      url: updatedUrl
    });
  } catch (error) {
    console.error('Error updating URL:', error);
    
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'URL already exists in your collection'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error updating URL',
      error: error.message
    });
  }
});

// @route   PUT /urls/:id/archive
// @desc    Archive/Unarchive URL
// @access  Private
router.put('/:id/archive', async (req, res) => {
  try {
    const url = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId
    });
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    await url.toggleArchive();
    
    res.json({
      success: true,
      message: url.archived ? 'URL archived successfully' : 'URL unarchived successfully',
      url
    });
  } catch (error) {
    console.error('Error archiving URL:', error);
    res.status(500).json({
      success: false,
      message: 'Error archiving URL',
      error: error.message
    });
  }
});

// @route   PUT /urls/:id/unarchive
// @desc    Unarchive URL
// @access  Private
router.put('/:id/unarchive', async (req, res) => {
  try {
    const url = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId
    });
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    url.archived = false;
    await url.save();
    
    res.json({
      success: true,
      message: 'URL unarchived successfully',
      url
    });
  } catch (error) {
    console.error('Error unarchiving URL:', error);
    res.status(500).json({
      success: false,
      message: 'Error unarchiving URL',
      error: error.message
    });
  }
});

// @route   PUT /urls/:id/restore
// @desc    Restore URL from trash
// @access  Private
router.put('/:id/restore', async (req, res) => {
  try {
    const url = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId
    });
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    await url.restoreFromTrash();
    
    res.json({
      success: true,
      message: 'URL restored successfully',
      url
    });
  } catch (error) {
    console.error('Error restoring URL:', error);
    res.status(500).json({
      success: false,
      message: 'Error restoring URL',
      error: error.message
    });
  }
});

// @route   POST /urls/:id/click
// @desc    Record URL click
// @access  Private
router.post('/:id/click', async (req, res) => {
  try {
    const url = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId,
      trashed: false
    });
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    await url.incrementClick();
    
    res.json({
      success: true,
      message: 'Click recorded successfully',
      clickCount: url.clickCount
    });
  } catch (error) {
    console.error('Error recording click:', error);
    res.status(500).json({
      success: false,
      message: 'Error recording click',
      error: error.message
    });
  }
});

// @route   PUT /urls/:id/read-status
// @desc    Update read status
// @access  Private
router.put('/:id/read-status', async (req, res) => {
  try {
    const { readStatus } = req.body;
    
    if (!['unread', 'reading', 'read'].includes(readStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid read status'
      });
    }
    
    const url = await URL.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.userId },
      { readStatus },
      { new: true }
    );
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Read status updated successfully',
      url
    });
  } catch (error) {
    console.error('Error updating read status:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating read status',
      error: error.message
    });
  }
});

// @route   PUT /urls/:id/rating
// @desc    Update rating
// @access  Private
router.put('/:id/rating', async (req, res) => {
  try {
    const { rating } = req.body;
    
    if (rating < 0 || rating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be between 0 and 5'
      });
    }
    
    const url = await URL.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.userId },
      { rating },
      { new: true }
    );
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Rating updated successfully',
      url
    });
  } catch (error) {
    console.error('Error updating rating:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating rating',
      error: error.message
    });
  }
});

// @route   DELETE /urls/:id
// @desc    Delete URL (soft delete - move to trash or permanent delete)
// @access  Private
router.delete('/:id', async (req, res) => {
  try {
    const { permanent } = req.query;
    
    const url = await URL.findOne({
      _id: req.params.id,
      userId: req.user.userId
    });
    
    if (!url) {
      return res.status(404).json({
        success: false,
        message: 'URL not found'
      });
    }
    
    if (permanent === 'true') {
      await URL.findOneAndDelete({
        _id: req.params.id,
        userId: req.user.userId
      });
      
      res.json({
        success: true,
        message: 'URL permanently deleted'
      });
    } else {
      await url.moveToTrash();
      
      res.json({
        success: true,
        message: 'URL moved to trash',
        url
      });
    }
  } catch (error) {
    console.error('Error deleting URL:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting URL',
      error: error.message
    });
  }
});

// @route   GET /urls/stats/overview
// @desc    Get URL statistics for user
// @access  Private
router.get('/stats/overview', async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const stats = await Promise.all([
      URL.countDocuments({ userId, trashed: false, archived: false }),
      URL.countDocuments({ userId, archived: true, trashed: false }),
      URL.countDocuments({ userId, trashed: true }),
      URL.countDocuments({ userId, isPinned: true, trashed: false }),
      URL.countDocuments({ userId, readStatus: 'unread', trashed: false }),
    ]);

    const topTags = await URL.aggregate([
      { $match: { userId: userId, trashed: false } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    const categoryStats = await URL.aggregate([
      { $match: { userId: userId, trashed: false } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    res.json({
      success: true,
      stats: {
        active: stats[0],
        archived: stats[1],
        trashed: stats[2],
        pinned: stats[3],
        unread: stats[4],
        topTags,
        categoryStats
      }
    });
  } catch (error) {
    console.error('Error fetching URL stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching URL statistics',
      error: error.message
    });
  }
});

// @route   GET /urls/stats/popular
// @desc    Get most clicked URLs for user
// @access  Private
router.get('/stats/popular', async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    
    const popularUrls = await URL.find({ 
      userId: req.user.userId,
      trashed: false, 
      clickCount: { $gt: 0 } 
    })
      .sort({ clickCount: -1 })
      .limit(parseInt(limit))
      .select('title url clickCount lastAccessed category');
    
    res.json({
      success: true,
      urls: popularUrls
    });
  } catch (error) {
    console.error('Error fetching popular URLs:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching popular URLs',
      error: error.message
    });
  }
});

module.exports = router;