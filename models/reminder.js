// models/reminder.js - Reminder model with trash support
const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  dueDate: {
    type: Date,
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  completed: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  category: {
    type: String,
    default: 'general'
  },
  tags: [{
    type: String,
    trim: true
  }],
  
  // Trash functionality
  trashed: {
    type: Boolean,
    default: false
  },
  trashedAt: {
    type: Date
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt field before saving
reminderSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Instance method to move reminder to trash
reminderSchema.methods.moveToTrash = function() {
  this.trashed = true;
  this.trashedAt = new Date();
  return this.save();
};

// Instance method to restore reminder from trash
reminderSchema.methods.restoreFromTrash = function() {
  this.trashed = false;
  this.trashedAt = null;
  return this.save();
};

// Static method to find non-trashed reminders
reminderSchema.statics.findActive = function(query = {}) {
  return this.find({ ...query, trashed: { $ne: true } });
};

// Static method to find trashed reminders
reminderSchema.statics.findTrashed = function(query = {}) {
  return this.find({ ...query, trashed: true });
};

module.exports = mongoose.model('Reminder', reminderSchema);
