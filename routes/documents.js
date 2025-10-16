// routes/documents.js - Debug version to identify the issue
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const router = express.Router();

// Add this debug middleware first
router.use((req, res, next) => {
  console.log(`DOCUMENTS - ${req.method} ${req.path}`);
  console.log('Query params:', req.query);
  console.log('Body:', req.body);
  next();
});

// Check if Document model exists
let Document;
try {
  Document = require('../models/document');
  console.log('Document model loaded successfully');
} catch (error) {
  console.error('Failed to load Document model:', error);
  // Create a simple fallback for testing
  Document = {
    find: () => Promise.resolve([]),
    findById: () => Promise.resolve(null),
    create: () => Promise.resolve({}),
    findByIdAndUpdate: () => Promise.resolve({}),
    deleteOne: () => Promise.resolve({ deletedCount: 0 })
  };
}

// Test route to verify the router works
router.get('/test', (req, res) => {
  console.log('DOCUMENTS - Test route hit');
  res.json({ message: 'Documents router is working', timestamp: new Date() });
});

// GET all documents with extensive error handling
router.get('/', async (req, res) => {
  console.log('DOCUMENTS - GET / route started');
  
  try {
    const { status = 'active' } = req.query;
    console.log('DOCUMENTS - Getting documents with status:', status);
    
    // Check if we're connected to MongoDB
    if (mongoose.connection.readyState !== 1) {
      console.error('MongoDB not connected. ReadyState:', mongoose.connection.readyState);
      return res.status(500).json({ 
        message: 'Database not connected',
        readyState: mongoose.connection.readyState 
      });
    }
    
    let filter = {};
    
    switch (status) {
      case 'active':
        filter = { trashed: false, archived: false };
        break;
      case 'trashed':
        filter = { trashed: true };
        break;
      case 'archived':
        filter = { trashed: false, archived: true };
        break;
      default:
        filter = { trashed: false, archived: false };
    }
    
    console.log('DOCUMENTS - Using filter:', filter);
    
    // Test if Document.find is a function
    if (typeof Document.find !== 'function') {
      console.error('Document.find is not a function:', typeof Document.find);
      return res.status(500).json({ message: 'Document model not properly loaded' });
    }
    
    const documents = await Document.find(filter).sort({ createdAt: -1 });
    console.log(`DOCUMENTS - Found ${documents.length} ${status} documents`);
    
    // Transform documents safely
    const transformedDocuments = documents.map(doc => {
      try {
        const docObj = doc.toObject ? doc.toObject() : doc;
        return {
          ...docObj,
          id: docObj._id ? docObj._id.toString() : 'unknown'
        };
      } catch (transformError) {
        console.error('Error transforming document:', transformError);
        return {
          id: 'error',
          title: 'Error loading document',
          error: true
        };
      }
    });
    
    res.json(transformedDocuments);
  } catch (error) {
    console.error('DOCUMENTS - Error in GET /:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      message: 'Failed to fetch documents',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// GET single document with debug
router.get('/:id', async (req, res) => {
  console.log('DOCUMENTS - GET /:id route started, ID:', req.params.id);
  
  try {
    const document = await Document.findById(req.params.id);
    console.log('DOCUMENTS - Found document:', document ? 'yes' : 'no');
    
    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }
    
    const docObj = document.toObject ? document.toObject() : document;
    const transformedDoc = {
      ...docObj,
      id: docObj._id ? docObj._id.toString() : 'unknown'
    };
    
    res.json(transformedDoc);
  } catch (error) {
    console.error('DOCUMENTS - Error in GET /:id:', error);
    res.status(500).json({ 
      message: 'Failed to fetch document',
      error: error.message
    });
  }
});

// Ensure upload directory exists
const uploadDir = path.join(__dirname, '..', 'uploads', 'documents');
console.log('Upload directory path:', uploadDir);

try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
    console.log('Created upload directory:', uploadDir);
  } else {
    console.log('Upload directory exists:', uploadDir);
  }
} catch (dirError) {
  console.error('Error creating upload directory:', dirError);
}

// Configure multer with debug
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    console.log('Multer destination called for file:', file.originalname);
    try {
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
        console.log('Created upload directory in multer:', uploadDir);
      }
      cb(null, uploadDir);
    } catch (error) {
      console.error('Error in multer destination:', error);
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    console.log('Multer filename called for file:', file.originalname);
    try {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const filename = uniqueSuffix + '-' + file.originalname;
      console.log('Generated filename:', filename);
      cb(null, filename);
    } catch (error) {
      console.error('Error in multer filename:', error);
      cb(error);
    }
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    console.log('Multer fileFilter called for:', file.mimetype);
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'image/jpeg',
      'image/png',
      'image/gif'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      console.log('File type accepted:', file.mimetype);
      cb(null, true);
    } else {
      console.log('File type rejected:', file.mimetype);
      cb(new Error('File type not allowed: ' + file.mimetype), false);
    }
  }
});
// Add this DELETE route to your documents router
// DELETE document (move to trash or permanent delete)
router.delete('/:id', async (req, res) => {
  console.log('DOCUMENTS - DELETE route started for ID:', req.params.id);
  
  try {
    const { id } = req.params;
    const { permanent } = req.query;
    
    console.log(`DOCUMENTS - ${permanent === 'true' ? 'Permanently deleting' : 'Moving to trash'} document:`, id);
    
    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      console.log('Invalid ObjectId format:', id);
      return res.status(400).json({ message: 'Invalid document ID format' });
    }
    
    if (permanent === 'true') {
      console.log('DOCUMENTS - Performing permanent deletion');
      
      // Permanent deletion - also delete file from disk
      const document = await Document.findById(id);
      if (!document) {
        console.log('Document not found for permanent deletion:', id);
        return res.status(404).json({ message: 'Document not found' });
      }
      
      console.log('Found document for deletion:', document.title);
      
      // Delete file from filesystem
      try {
        if (fs.existsSync(document.filePath)) {
          await fs.promises.unlink(document.filePath);
          console.log('DOCUMENTS - File deleted from disk:', document.filePath);
        } else {
          console.warn('DOCUMENTS - File already missing from disk:', document.filePath);
        }
      } catch (fileError) {
        console.warn('DOCUMENTS - Could not delete file from disk:', fileError.message);
        // Continue with database deletion even if file deletion fails
      }
      
      // Delete from database
      const result = await Document.deleteOne({ _id: id });
      console.log('Database deletion result:', result);
      
      if (result.deletedCount === 0) {
        console.log('No document was deleted from database');
        return res.status(404).json({ message: 'Document not found' });
      }
      
      console.log('DOCUMENTS - Permanently deleted document successfully');
      res.json({ message: 'Document permanently deleted' });
      
    } else {
      console.log('DOCUMENTS - Moving to trash');
      
      // Move to trash
      const document = await Document.findByIdAndUpdate(
        id,
        { 
          trashed: true, 
          trashedAt: new Date(),
          updatedAt: new Date()
        },
        { new: true }
      );
      
      if (!document) {
        console.log('Document not found for trash operation:', id);
        return res.status(404).json({ message: 'Document not found' });
      }
      
      console.log('DOCUMENTS - Moved to trash successfully');
      
      // Transform document for response
      const responseDoc = {
        ...document.toObject(),
        id: document._id.toString()
      };
      
      res.json({ 
        message: 'Document moved to trash', 
        document: responseDoc
      });
    }
    
  } catch (error) {
    console.error('DOCUMENTS - Error in DELETE route:', error);
    console.error('Error stack:', error.stack);
    
    if (error.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid document ID' });
    }
    
    res.status(500).json({ 
      message: 'Failed to delete document',
      error: error.message 
    });
  }
});

// POST create new document with extensive debugging
router.post('/', upload.single('file'), async (req, res) => {
  console.log('DOCUMENTS - POST / route started');
  console.log('Request file:', req.file);
  console.log('Request body:', req.body);
  
  try {
    if (!req.file) {
      console.log('No file uploaded');
      return res.status(400).json({ message: 'No file uploaded' });
    }

    // Verify file was actually saved
    if (!fs.existsSync(req.file.path)) {
      console.error('File was not saved to:', req.file.path);
      return res.status(500).json({ message: 'File upload failed - file not saved' });
    }

    console.log('File successfully saved to:', req.file.path);
    
    const documentData = {
      title: req.body.title || req.file.originalname,
      description: req.body.description || '',
      fileName: req.file.originalname,
      filePath: req.file.path,
      fileSize: req.file.size,
      fileType: req.file.mimetype,
      tags: req.body.tags ? req.body.tags.split(',').map(tag => tag.trim()) : [],
      reminderDate: req.body.reminderDate || null,
      reminderTime: req.body.reminderTime || null,
      trashed: false,
      trashedAt: null,
      archived: false,
      archivedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    console.log('Document data to save:', documentData);
    
    const document = new Document(documentData);
    const savedDoc = await document.save();
    
    console.log('DOCUMENTS - Created document:', savedDoc._id);
    
    const responseDoc = {
      ...savedDoc.toObject(),
      id: savedDoc._id.toString()
    };
    
    res.status(201).json(responseDoc);
  } catch (error) {
    console.error('DOCUMENTS - Error creating document:', error);
    console.error('Error stack:', error.stack);
    
    // Clean up file if database save failed
    if (req.file && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
        console.log('Cleaned up uploaded file after error');
      } catch (cleanupError) {
        console.error('Failed to clean up file:', cleanupError);
      }
    }
    
    res.status(500).json({ 
      message: 'Failed to create document',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Error handling middleware for this router
router.use((error, req, res, next) => {
  console.error('DOCUMENTS - Router error handler:', error);
  console.error('Error stack:', error.stack);
  
  if (error instanceof multer.MulterError) {
    console.log('Multer error detected:', error.code);
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'File too large (max 10MB)' });
    }
    return res.status(400).json({ message: 'Upload error: ' + error.message });
  }
  
  if (error.code === 'ENOENT') {
    console.error('File system error:', error);
    return res.status(500).json({ 
      message: 'File system error - upload directory may not exist',
      error: error.message 
    });
  }
  
  res.status(500).json({ 
    message: 'Internal server error in documents router',
    error: error.message,
    stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
  });
});

module.exports = router;