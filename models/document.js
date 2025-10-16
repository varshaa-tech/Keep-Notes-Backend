// models/document.js
const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
  },
  fileName: {
    type: String,
  },
  fileSize: {
    type: Number,
  },
  fileType: {
    type: String,
  },
  content: {
    type: String,  // storing base64 content
  },
  tags: {
    type: [String],
    default: []
  },
  reminderDate: {
    type: String,
  },
  reminderTime: {
    type: String,
  },
  dateAdded: {
    type: Date,
    default: Date.now,
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Document', documentSchema);