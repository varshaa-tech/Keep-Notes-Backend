// routes/reminders.js - Enhanced with trash and archive support
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Reminder = require('../models/reminder');

// GET all reminders with status filter
router.get('/', async (req, res) => {
  try {
    const { status = 'active' } = req.query;
    console.log('REMINDERS - Getting reminders with status:', status);
    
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
    
    const reminders = await Reminder.find(filter).sort({ createdAt: -1 });
    console.log(`REMINDERS - Found ${reminders.length} ${status} reminders`);
    
    res.json(reminders);
  } catch (error) {
    console.error('Error fetching reminders:', error);
    res.status(500).json({ message: 'Failed to fetch reminders' });
  }
});

// GET single reminder
router.get('/:id', async (req, res) => {
  try {
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found' });
    }
    res.json(reminder);
  } catch (error) {
    console.error('Error fetching reminder:', error);
    res.status(500).json({ message: 'Failed to fetch reminder' });
  }
});

// POST create new reminder
router.post('/', async (req, res) => {
  try {
    const reminderData = {
      ...req.body,
      trashed: false,
      trashedAt: null,
      archived: false,
      archivedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    const reminder = new Reminder(reminderData);
    await reminder.save();
    
    console.log('REMINDERS - Created reminder:', reminder._id);
    res.status(201).json(reminder);
  } catch (error) {
    console.error('Error creating reminder:', error);
    res.status(500).json({ message: 'Failed to create reminder' });
  }
});

// PUT update reminder
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    console.log('REMINDERS - Updating reminder:', id);
    
    const updateData = {
      ...req.body,
      updatedAt: new Date()
    };
    
    // Remove fields that shouldn't be directly updated
    delete updateData.trashed;
    delete updateData.trashedAt;
    delete updateData.archived;
    delete updateData.archivedAt;
    delete updateData.createdAt;
    
    const reminder = await Reminder.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found' });
    }
    
    console.log('REMINDERS - Updated reminder successfully');
    res.json({ 
      message: 'Reminder updated successfully', 
      reminder 
    });
  } catch (error) {
    console.error('Error updating reminder:', error);
    res.status(500).json({ message: 'Failed to update reminder' });
  }
});

// DELETE reminder (move to trash or permanent delete)
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { permanent } = req.query;
    
    console.log(`REMINDERS - ${permanent ? 'Permanently deleting' : 'Moving to trash'} reminder:`, id);
    
    if (permanent === 'true') {
      // Permanent deletion
      const result = await Reminder.deleteOne({ _id: id });
      
      if (result.deletedCount === 0) {
        return res.status(404).json({ message: 'Reminder not found' });
      }
      
      console.log('REMINDERS - Permanently deleted reminder');
      res.json({ message: 'Reminder permanently deleted' });
    } else {
      // Move to trash
      const reminder = await Reminder.findByIdAndUpdate(
        id,
        { 
          trashed: true, 
          trashedAt: new Date(),
          updatedAt: new Date()
        },
        { new: true }
      );
      
      if (!reminder) {
        return res.status(404).json({ message: 'Reminder not found' });
      }
      
      console.log('REMINDERS - Moved to trash successfully');
      res.json({ 
        message: 'Reminder moved to trash', 
        reminder 
      });
    }
  } catch (error) {
    console.error('Error deleting reminder:', error);
    res.status(500).json({ message: 'Failed to delete reminder' });
  }
});

// PUT move reminder to trash
router.put('/:id/trash', async (req, res) => {
  try {
    const { id } = req.params;
    console.log('REMINDERS - Moving to trash:', id);
    
    const reminder = await Reminder.findByIdAndUpdate(
      id,
      { 
        trashed: true, 
        trashedAt: new Date(),
        updatedAt: new Date()
      },
      { new: true }
    );
    
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found' });
    }
    
    console.log('REMINDERS - Moved to trash successfully');
    res.json({ 
      message: 'Reminder moved to trash', 
      reminder 
    });
  } catch (error) {
    console.error('Error moving reminder to trash:', error);
    res.status(500).json({ message: 'Failed to move reminder to trash' });
  }
});

// PUT restore reminder from trash
router.put('/:id/restore', async (req, res) => {
  try {
    const { id } = req.params;
    console.log('REMINDERS - Restoring from trash:', id);
    
    const reminder = await Reminder.findOneAndUpdate(
      { _id: id, trashed: true },
      { 
        trashed: false, 
        trashedAt: null,
        updatedAt: new Date()
      },
      { new: true }
    );
    
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found in trash' });
    }
    
    console.log('REMINDERS - Restored from trash successfully');
    res.json({ 
      message: 'Reminder restored from trash', 
      reminder 
    });
  } catch (error) {
    console.error('Error restoring reminder:', error);
    res.status(500).json({ message: 'Failed to restore reminder' });
  }
});

// PUT archive reminder
router.put('/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;
    console.log('REMINDERS - Archiving reminder:', id);
    
    const reminder = await Reminder.findByIdAndUpdate(
      id,
      { 
        archived: true, 
        archivedAt: new Date(),
        updatedAt: new Date()
      },
      { new: true }
    );
    
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found' });
    }
    
    console.log('REMINDERS - Archived successfully');
    res.json({ 
      message: 'Reminder archived', 
      reminder 
    });
  } catch (error) {
    console.error('Error archiving reminder:', error);
    res.status(500).json({ message: 'Failed to archive reminder' });
  }
});

// PUT unarchive reminder
router.put('/:id/unarchive', async (req, res) => {
  try {
    const { id } = req.params;
    console.log('REMINDERS - Unarchiving reminder:', id);
    
    const reminder = await Reminder.findOneAndUpdate(
      { _id: id, archived: true },
      { 
        archived: false, 
        archivedAt: null,
        updatedAt: new Date()
      },
      { new: true }
    );
    
    if (!reminder) {
      return res.status(404).json({ message: 'Reminder not found in archive' });
    }
    
    console.log('REMINDERS - Unarchived successfully');
    res.json({ 
      message: 'Reminder unarchived', 
      reminder 
    });
  } catch (error) {
    console.error('Error unarchiving reminder:', error);
    res.status(500).json({ message: 'Failed to unarchive reminder' });
  }
});

// POST bulk operations
router.post('/bulk/:action', async (req, res) => {
  try {
    const { action } = req.params;
    const { ids } = req.body;
    
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'IDs array is required' });
    }
    
    console.log(`REMINDERS - Bulk ${action} for ${ids.length} reminders`);
    
    let updateData = {};
    let filter = { _id: { $in: ids } };
    let message = '';
    
    switch (action) {
      case 'trash':
        updateData = { trashed: true, trashedAt: new Date(), updatedAt: new Date() };
        filter = { ...filter, trashed: false };
        message = 'Reminders moved to trash';
        break;
        
      case 'restore':
        updateData = { trashed: false, trashedAt: null, updatedAt: new Date() };
        filter = { ...filter, trashed: true };
        message = 'Reminders restored from trash';
        break;
        
      case 'archive':
        updateData = { archived: true, archivedAt: new Date(), updatedAt: new Date() };
        filter = { ...filter, archived: false };
        message = 'Reminders archived';
        break;
        
      case 'unarchive':
        updateData = { archived: false, archivedAt: null, updatedAt: new Date() };
        filter = { ...filter, archived: true };
        message = 'Reminders unarchived';
        break;
        
      case 'delete':
        const deleteResult = await Reminder.deleteMany({ _id: { $in: ids } });
        return res.json({ 
          message: 'Reminders permanently deleted', 
          deletedCount: deleteResult.deletedCount 
        });
        
      default:
        return res.status(400).json({ message: 'Invalid bulk action' });
    }
    
    const result = await Reminder.updateMany(filter, updateData);
    
    console.log(`REMINDERS - Bulk ${action} completed: ${result.modifiedCount} updated`);
    res.json({ 
      message, 
      modifiedCount: result.modifiedCount 
    });
  } catch (error) {
    console.error(`Error in bulk ${req.params.action}:`, error);
    res.status(500).json({ message: `Failed to perform bulk ${req.params.action}` });
  }
});

module.exports = router;