const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser'); // Add this
require('dotenv').config();
const mongoose = require('mongoose');

// Routes
const documentRoutes = require('./routes/documents');
const noteRoutes = require('./routes/notes');
const reminderRoutes = require('./routes/reminders');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const trashRoutes = require('./routes/trash');

const app = express();

// Middleware
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:5173'],
  credentials: true // Important for cookies
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser()); // Add this middleware

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  if (req.body && Object.keys(req.body).length > 0) {
    console.log('Request body keys:', Object.keys(req.body));
  }
  next();
});

// Connect to MongoDB
async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      dbName: 'keep-notes'
    });
    console.log('✅ Connected to MongoDB');
    
    // Check if we need to run migration
    await checkAndRunMigration();
    
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    process.exit(1);
  }
}

// Check and run migration for trash fields
async function checkAndRunMigration() {
  try {
    const Note = require('./models/note');
    
    // Check if any notes exist without trash fields
    const notesWithoutTrashFields = await Note.countDocuments({
      $or: [
        { trashed: { $exists: false } },
        { trashedAt: { $exists: false } }
      ]
    });

    if (notesWithoutTrashFields > 0) {
      console.log(`🔄 Running migration for ${notesWithoutTrashFields} notes...`);
      
      const result = await Note.updateMany(
        {
          $or: [
            { trashed: { $exists: false } },
            { trashedAt: { $exists: false } }
          ]
        },
        {
          $set: {
            trashed: false,
            trashedAt: null
          }
        }
      );
      
      console.log(`✅ Migration completed! Updated ${result.modifiedCount} notes.`);
      
      // Create indexes
      await Note.collection.createIndex({ trashed: 1 });
      await Note.collection.createIndex({ trashedAt: 1 });
      await Note.collection.createIndex({ trashed: 1, updatedAt: -1 });
      await Note.collection.createIndex({ archived: 1, trashed: 1 });
      
      console.log('✅ Database indexes created.');
    } else {
      console.log('✅ No migration needed - all notes have trash fields.');
    }
  } catch (error) {
    console.error('❌ Migration error:', error);
  }
}

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/documents', documentRoutes);
app.use('/notes', noteRoutes);
app.use('/reminders', reminderRoutes);
app.use('/trash', trashRoutes);


// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error occurred:', err);
  res.status(500).json({ 
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

const PORT = process.env.PORT || 3000;

async function startServer() {
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
    console.log('📝 Available endpoints:');
    console.log('  - GET    /health');
    console.log('  - POST   /api/auth/register');
    console.log('  - POST   /api/auth/login');
    console.log('  - POST   /api/auth/refresh');
    console.log('  - POST   /api/auth/logout');
    console.log('  - POST   /api/auth/logout-all');
    console.log('  - GET    /api/auth/me');
    console.log('  - PUT    /api/auth/change-password');
    console.log('  - GET    /notes (with ?status=active|trashed|archived)');
    console.log('  - POST   /notes');
    console.log('  - PUT    /notes/:id');
    console.log('  - PUT    /notes/:id/trash');
    console.log('  - PUT    /notes/:id/restore');
    console.log('  - PUT    /notes/:id/archive');
    console.log('  - PUT    /notes/:id/unarchive');
    console.log('  - DELETE /notes/:id (moves to trash)');
    console.log('  - DELETE /notes/:id?permanent=true (permanent delete)');
    console.log('  - GET    /trash/stats');
    console.log('  - DELETE /trash/empty');
    console.log('  - POST   /trash/bulk/restore');
    console.log('  - POST   /trash/bulk/delete');
    console.log('  - POST   /trash/bulk/move');
  });

  // Graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n🛑 Received SIGINT. Shutting down gracefully...');
    server.close(() => {
      console.log('✅ Server closed.');
      mongoose.connection.close(() => {
        console.log('✅ MongoDB connection closed.');
        process.exit(0);
      });
    });
  });
}

startServer().catch(error => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});