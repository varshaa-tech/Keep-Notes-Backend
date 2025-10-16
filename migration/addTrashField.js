// migration/addTrashFieldsComplete.js
// Run this script once to add trash fields to existing notes, reminders, and documents

const mongoose = require('mongoose');

// Import your models (adjust paths as needed)
const Note = require('../models/note');
const Reminder = require('../models/reminder');
const Document = require('../models/document');

async function migrateAllCollections() {
  try {
    await mongoose.connect('your-mongodb-connection-string'); // Replace with your actual connection string
    
    console.log('Starting migration to add trash fields to all collections...');
    
    // Migrate Notes
    console.log('Migrating Notes...');
    const noteResult = await Note.updateMany(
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
    console.log(`Notes: Updated ${noteResult.modifiedCount} documents.`);
    
    // Migrate Reminders
    console.log('Migrating Reminders...');
    const reminderResult = await Reminder.updateMany(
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
    ).catch(err => {
      console.log('Reminder model not found or error:', err.message);
      return { modifiedCount: 0 };
    });
    console.log(`Reminders: Updated ${reminderResult.modifiedCount} documents.`);
    
    // Migrate Documents
    console.log('Migrating Documents...');
    const documentResult = await Document.updateMany(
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
    ).catch(err => {
      console.log('Document model not found or error:', err.message);
      return { modifiedCount: 0 };
    });
    console.log(`Documents: Updated ${documentResult.modifiedCount} documents.`);
    
    // Create indexes for better performance
    console.log('Creating indexes...');
    
    // Notes indexes
    try {
      await Note.collection.createIndex({ trashed: 1 });
      await Note.collection.createIndex({ trashedAt: 1 });
      await Note.collection.createIndex({ trashed: 1, updatedAt: -1 });
      await Note.collection.createIndex({ trashed: 1, trashedAt: -1 });
      console.log('Notes indexes created successfully!');
    } catch (err) {
      console.log('Notes index creation error:', err.message);
    }
    
    // Reminders indexes
    try {
      await Reminder.collection.createIndex({ trashed: 1 });
      await Reminder.collection.createIndex({ trashedAt: 1 });
      await Reminder.collection.createIndex({ trashed: 1, updatedAt: -1 });
      await Reminder.collection.createIndex({ trashed: 1, trashedAt: -1 });
      console.log('Reminders indexes created successfully!');
    } catch (err) {
      console.log('Reminders index creation error:', err.message);
    }
    
    // Documents indexes
    try {
      await Document.collection.createIndex({ trashed: 1 });
      await Document.collection.createIndex({ trashedAt: 1 });
      await Document.collection.createIndex({ trashed: 1, updatedAt: -1 });
      await Document.collection.createIndex({ trashed: 1, trashedAt: -1 });
      console.log('Documents indexes created successfully!');
    } catch (err) {
      console.log('Documents index creation error:', err.message);
    }
    
    console.log('\n=== Migration Summary ===');
    console.log(`Notes: ${noteResult.modifiedCount} updated`);
    console.log(`Reminders: ${reminderResult.modifiedCount} updated`);
    console.log(`Documents: ${documentResult.modifiedCount} updated`);
    console.log(`Total: ${noteResult.modifiedCount + reminderResult.modifiedCount + documentResult.modifiedCount} documents updated`);
    
  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    await mongoose.connection.close();
    console.log('Database connection closed.');
  }
}

// Run the migration
migrateAllCollections();