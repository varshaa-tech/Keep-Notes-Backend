// routes/dashboard.js
const express = require('express');
const router = express.Router();
const Note = require('../models/note');
const Document = require('../models/document');
const Url = require('../models/Url');
const Reminder = require('../models/reminder');
const authMiddleware = require('../middleware/auth');

router.use(authMiddleware);

// GET /dashboard/stats - Get user's comprehensive statistics
router.get('/stats', async (req, res) => {
  try {
    const userId = req.user.userId;
    
    const [
      noteStats,
      documentStats,
      urlStats,
      reminderStats
    ] = await Promise.all([
      Note.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $and: [{ $eq: ['$trashed', false] }, { $eq: ['$archived', false] }] }, 1, 0] } },
            archived: { $sum: { $cond: ['$archived', 1, 0] } },
            trashed: { $sum: { $cond: ['$trashed', 1, 0] } },
            pinned: { $sum: { $cond: ['$isPinned', 1, 0] } },
            withReminders: { $sum: { $cond: [{ $ne: ['$reminder.date', null] }, 1, 0] } }
          }
        }
      ]),
      Document.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $and: [{ $eq: ['$trashed', false] }, { $eq: ['$archived', false] }] }, 1, 0] } },
            archived: { $sum: { $cond: ['$archived', 1, 0] } },
            trashed: { $sum: { $cond: ['$trashed', 1, 0] } },
            totalSize: { $sum: '$size' },
            withReminders: { $sum: { $cond: [{ $ne: ['$reminder.date', null] }, 1, 0] } }
          }
        }
      ]),
      Url.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $and: [{ $eq: ['$trashed', false] }, { $eq: ['$archived', false] }] }, 1, 0] } },
            archived: { $sum: { $cond: ['$archived', 1, 0] } },
            trashed: { $sum: { $cond: ['$trashed', 1, 0] } },
            totalClicks: { $sum: '$clickCount' },
            withReminders: { $sum: { $cond: [{ $ne: ['$reminder.date', null] }, 1, 0] } }
          }
        }
      ]),
      Reminder.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $and: [{ $eq: ['$trashed', false] }, { $eq: ['$archived', false] }, { $eq: ['$completed', false] }] }, 1, 0] } },
            completed: { $sum: { $cond: ['$completed', 1, 0] } },
            archived: { $sum: { $cond: ['$archived', 1, 0] } },
            trashed: { $sum: { $cond: ['$trashed', 1, 0] } },
            overdue: { $sum: { $cond: [{ $and: [{ $lt: ['$date', new Date()] }, { $eq: ['$completed', false] }, { $eq: ['$trashed', false] }] }, 1, 0] } },
            upcoming: { $sum: { $cond: [{ $and: [{ $gte: ['$date', new Date()] }, { $lte: ['$date', new Date(Date.now() + 7*24*60*60*1000)] }, { $eq: ['$completed', false] }, { $eq: ['$trashed', false] }] }, 1, 0] } }
          }
        }
      ])
    ]);

    // Get recent activity
    const recentActivity = await Promise.all([
      Note.find({ userId, trashed: false }).sort({ updatedAt: -1 }).limit(5).select('title updatedAt'),
      Document.find({ userId, trashed: false }).sort({ updatedAt: -1 }).limit(5).select('title updatedAt'),
      Url.find({ userId, trashed: false }).sort({ updatedAt: -1 }).limit(5).select('title url updatedAt'),
      Reminder.find({ userId, trashed: false }).sort({ updatedAt: -1 }).limit(5).select('title date updatedAt')
    ]);

    const stats = {
      overview: {
        totalItems: (noteStats[0]?.total || 0) + (documentStats[0]?.total || 0) + (urlStats[0]?.total || 0) + (reminderStats[0]?.total || 0),
        activeItems: (noteStats[0]?.active || 0) + (documentStats[0]?.active || 0) + (urlStats[0]?.active || 0) + (reminderStats[0]?.active || 0),
        archivedItems: (noteStats[0]?.archived || 0) + (documentStats[0]?.archived || 0) + (urlStats[0]?.archived || 0) + (reminderStats[0]?.archived || 0),
        trashedItems: (noteStats[0]?.trashed || 0) + (documentStats[0]?.trashed || 0) + (urlStats[0]?.trashed || 0) + (reminderStats[0]?.trashed || 0),
        totalReminders: (noteStats[0]?.withReminders || 0) + (documentStats[0]?.withReminders || 0) + (urlStats[0]?.withReminders || 0) + (reminderStats[0]?.total || 0)
      },
      notes: noteStats[0] || { total: 0, active: 0, archived: 0, trashed: 0, pinned: 0, withReminders: 0 },
      documents: {
        ...(documentStats[0] || { total: 0, active: 0, archived: 0, trashed: 0, totalSize: 0, withReminders: 0 }),
        averageSize: documentStats[0]?.total ? Math.round(documentStats[0].totalSize / documentStats[0].total) : 0
      },
      urls: urlStats[0] || { total: 0, active: 0, archived: 0, trashed: 0, totalClicks: 0, withReminders: 0 },
      reminders: reminderStats[0] || { total: 0, active: 0, completed: 0, archived: 0, trashed: 0, overdue: 0, upcoming: 0 },
      recentActivity: {
        notes: recentActivity[0].map(item => ({ ...item.toObject(), type: 'note' })),
        documents: recentActivity[1].map(item => ({ ...item.toObject(), type: 'document' })),
        urls: recentActivity[2].map(item => ({ ...item.toObject(), type: 'url' })),
        reminders: recentActivity[3].map(item => ({ ...item.toObject(), type: 'reminder' }))
      }
    };

    res.json({
      success: true,
      stats,
      generatedAt: new Date()
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics'
    });
  }
});

// GET /dashboard/upcoming - Get upcoming reminders and tasks
router.get('/upcoming', async (req, res) => {
  try {
    const userId = req.user.userId;
    const { days = 7 } = req.query;
    const endDate = new Date(Date.now() + parseInt(days) * 24 * 60 * 60 * 1000);

    const [noteReminders, documentReminders, urlReminders, reminders] = await Promise.all([
      Note.find({
        userId,
        trashed: false,
        'reminder.date': { $gte: new Date(), $lte: endDate }
      }).sort({ 'reminder.date': 1 }).select('title reminder'),
      Document.find({
        userId,
        trashed: false,
        'reminder.date': { $gte: new Date(), $lte: endDate }
      }).sort({ 'reminder.date': 1 }).select('title reminder'),
      Url.find({
        userId,
        trashed: false,
        'reminder.date': { $gte: new Date(), $lte: endDate }
      }).sort({ 'reminder.date': 1 }).select('title url reminder'),
      Reminder.find({
        userId,
        trashed: false,
        completed: false,
        date: { $gte: new Date(), $lte: endDate }
      }).sort({ date: 1 }).select('title description date time priority')
    ]);

    const upcomingItems = [
      ...noteReminders.map(item => ({ ...item.toObject(), type: 'note' })),
      ...documentReminders.map(item => ({ ...item.toObject(), type: 'document' })),
      ...urlReminders.map(item => ({ ...item.toObject(), type: 'url' })),
      ...reminders.map(item => ({ ...item.toObject(), type: 'reminder' }))
    ].sort((a, b) => {
      const dateA = a.reminder?.date || a.date;
      const dateB = b.reminder?.date || b.date;
      return new Date(dateA) - new Date(dateB);
    });

    res.json({
      success: true,
      upcoming: upcomingItems,
      count: upcomingItems.length,
      period: `${days} days`
    });
  } catch (error) {
    console.error('Upcoming items error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch upcoming items'
    });
  }
});

module.exports = router;