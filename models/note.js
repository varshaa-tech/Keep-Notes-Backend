// models/note.js
const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true // For faster queries
  },
  title: {
    type: String,
    required: true
  },
  content: {
    type: String,
    default: ''
  },
  color: {
    type: String,
    default: '#ffffff'
  },
  pinned: {
    type: Boolean,
    default: false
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
  todos: [{
    text: String,
    completed: Boolean
  }]
}, {
  timestamps: true
});

// Compound indexes for common queries
noteSchema.index({ userId: 1, trashed: 1, archived: 1 });
noteSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('Note', noteSchema);