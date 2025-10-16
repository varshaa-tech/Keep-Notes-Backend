const jwt = require('jsonwebtoken');
const User = require('../models/user');

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.header('Authorization');
    const token = authHeader && authHeader.startsWith('Bearer ') 
      ? authHeader.substring(7) 
      : null;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access token is required'
      });
    }

    // Verify and decode token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Fetch user by ID from token
    const user = await User.findById(decoded.userId);

    // Check if user exists and is active
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'User not found or account deactivated'
      });
    }

    // Attach user context to request for downstream use
    req.user = {
      userId: user._id,
      username: user.username,
      email: user.email
    };

    next(); // Proceed to next middleware or route
  } catch (error) {
    console.error('Auth middleware error:', error);

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }

    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error in authentication'
    });
  }
};

module.exports = authMiddleware;

// ============================================================================
// ✅ AUTHENTICATED & USER-CONTEXT ENFORCED ROUTES
// This middleware ensures:
//   - A valid JWT access token is provided
//   - The user exists in the DB and is active
//   - The request has `req.user = { userId, username, email }`
// Use this middleware to protect routes that require login
// ============================================================================
