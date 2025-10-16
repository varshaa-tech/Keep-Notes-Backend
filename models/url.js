// models/url.js
const mongoose = require('mongoose');

const urlSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  url: {
    type: String,
    required: true,
    trim: true,
    validate: {
      validator: function(v) {
        return /^https?:\/\/.+/.test(v);
      },
      message: 'URL must be a valid HTTP or HTTPS URL'
    }
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  favicon: {
    type: String,
    trim: true
  },
  category: {
    type: String,
    enum: ['bookmark', 'article', 'video', 'tool', 'documentation', 'social', 'news', 'shopping', 'other'],
    default: 'bookmark'
  },
  color: {
    type: String,
    default: '#3b82f6',
    match: /^#[0-9A-F]{6}$/i
  },
  archived: {
    type: Boolean,
    default: false
  },
  trashed: {
    type: Boolean,
    default: false
  },
  trashedAt: {
    type: Date,
    default: null
  },
  clickCount: {
    type: Number,
    default: 0
  },
  lastAccessed: {
    type: Date
  },
  isPinned: {
    type: Boolean,
    default: false
  },
  isPrivate: {
    type: Boolean,
    default: false
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  // Metadata extracted from the URL
  metadata: {
    siteName: String,
    author: String,
    publishedTime: Date,
    modifiedTime: Date,
    section: String,
    keywords: [String],
    ogImage: String,
    twitterImage: String
  },
  // User who created this URL
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  // Folder/collection organization
  folder: {
    type: String,
    trim: true,
    default: 'default'
  },
  // Reading status for articles
  readStatus: {
    type: String,
    enum: ['unread', 'reading', 'read'],
    default: 'unread'
  },
  // Rating system
  rating: {
    type: Number,
    min: 0,
    max: 5,
    default: 0
  },
  // Custom notes about the URL
  notes: {
    type: String,
    maxlength: 2000
  }
}, {
  timestamps: true
});

// Compound indexes for better performance
urlSchema.index({ userId: 1, title: 'text', description: 'text', tags: 'text', notes: 'text' });
urlSchema.index({ userId: 1, tags: 1 });
urlSchema.index({ userId: 1, category: 1 });
urlSchema.index({ userId: 1, archived: 1, trashed: 1 });
urlSchema.index({ userId: 1, trashed: 1, updatedAt: -1 });
urlSchema.index({ userId: 1, isPinned: -1, createdAt: -1 });
urlSchema.index({ userId: 1, folder: 1 });
urlSchema.index({ userId: 1, readStatus: 1 });
urlSchema.index({ userId: 1, url: 1 }, { unique: true });

// Virtual for domain extraction
urlSchema.virtual('domain').get(function() {
  try {
    return new URL(this.url).hostname.replace('www.', '');
  } catch {
    return 'unknown';
  }
});

// Virtual for formatted creation date
urlSchema.virtual('formattedDate').get(function() {
  return this.createdAt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
});

// Virtual for time ago
urlSchema.virtual('timeAgo').get(function() {
  const now = new Date();
  const diff = now - this.createdAt;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} years ago`;
});

// Method to increment click count
urlSchema.methods.incrementClick = function() {
  this.clickCount += 1;
  this.lastAccessed = new Date();
  return this.save();
};

// Method to move to trash
urlSchema.methods.moveToTrash = function() {
  this.trashed = true;
  this.trashedAt = new Date();
  return this.save();
};

// Method to restore from trash
urlSchema.methods.restoreFromTrash = function() {
  this.trashed = false;
  this.trashedAt = null;
  return this.save();
};

// Method to toggle archive status
urlSchema.methods.toggleArchive = function() {
  this.archived = !this.archived;
  return this.save();
};

// Method to toggle pin status
urlSchema.methods.togglePin = function() {
  this.isPinned = !this.isPinned;
  return this.save();
};

// Static method to get URLs by status for a specific user
urlSchema.statics.getByStatus = function(userId, status, options = {}) {
  let query = { userId };
  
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
  
  return this.find(query, null, options);
};

// Pre-save middleware to handle URL normalization
urlSchema.pre('save', function(next) {
  if (this.isModified('url')) {
    // Normalize URL (remove trailing slashes, etc.)
    try {
      const urlObj = new URL(this.url);
      this.url = urlObj.href;
    } catch (error) {
      return next(error);
    }
  }
  next();
});

// Pre-save middleware to update trashedAt when trashed status changes
urlSchema.pre('save', function(next) {
  if (this.isModified('trashed')) {
    if (this.trashed && !this.trashedAt) {
      this.trashedAt = new Date();
    } else if (!this.trashed) {
      this.trashedAt = null;
    }
  }
  next();
});

module.exports = mongoose.model('URL', urlSchema);