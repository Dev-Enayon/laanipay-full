const jwt = require('jsonwebtoken');
const { pool } = require('../models/db');

const authenticate = async (req, res, next) => {
  try {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) return res.status(401).json({ error: 'No token provided' });
    const token = auth.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query('SELECT id, fullname, email, role, status, activated, wallet_balance, total_earnings, rank, referral_code FROM users WHERE id = $1', [decoded.userId]);
    if (!result.rows.length) return res.status(401).json({ error: 'User not found' });
    if (result.rows[0].status === 'suspended') return res.status(403).json({ error: 'Account suspended' });
    req.user = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
};

const requireActivation = (req, res, next) => {
  if (!req.user.activated) return res.status(403).json({ error: 'Account not activated. Please pay activation fee.' });
  next();
};

module.exports = { authenticate, requireAdmin, requireActivation };
