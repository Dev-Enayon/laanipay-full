const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { pool } = require('../models/db');
const { authenticate } = require('../middleware/auth');
const { sendEmail, templates } = require('../utils/email');

const genTokens = (userId) => ({
  accessToken:  jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }),
  refreshToken: jwt.sign({ userId }, process.env.JWT_REFRESH_SECRET, { expiresIn: '30d' }),
});

function genReferralCode(fullname) {
  const base = fullname.replace(/\s+/g, '').toUpperCase().slice(0, 4);
  return base + Math.floor(1000 + Math.random() * 9000);
}

// POST /api/auth/register
router.post('/register', [
  body('fullname').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('phone').trim().notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { fullname, email, phone, password, referralCode } = req.body;

  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) return res.status(409).json({ error: 'Email already registered' });

    // Find referrer
    let referrerId = null;
    if (referralCode) {
      const ref = await pool.query('SELECT id FROM users WHERE referral_code = $1', [referralCode.toUpperCase()]);
      if (ref.rows.length) referrerId = ref.rows[0].id;
    }

    const hash = await bcrypt.hash(password, 12);
    const myCode = genReferralCode(fullname);

    const result = await pool.query(`
      INSERT INTO users (fullname, email, phone, password_hash, referral_code, referred_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, fullname, email, phone, role, status, activated, referral_code, wallet_balance, total_earnings, rank
    `, [fullname, email, phone, hash, myCode, referrerId]);

    const user = result.rows[0];
    const { accessToken, refreshToken } = genTokens(user.id);
    await pool.query('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL \'30 days\')', [user.id, refreshToken]);

    // Send welcome email
    const { subject, html } = templates.welcome(user);
    await sendEmail({ to: email, subject, html });

    res.status(201).json({ user, accessToken, refreshToken });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: 'Invalid credentials' });

  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (!result.rows.length) return res.status(401).json({ error: 'Invalid email or password' });

    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });
    if (user.status === 'suspended') return res.status(403).json({ error: 'Account suspended. Contact support.' });

    const { accessToken, refreshToken } = genTokens(user.id);
    await pool.query('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL \'30 days\')', [user.id, refreshToken]);
    await pool.query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);

    const { password_hash, ...safeUser } = user;
    res.json({ user: safeUser, accessToken, refreshToken });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(401).json({ error: 'No refresh token' });
  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const stored = await pool.query('SELECT * FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()', [refreshToken]);
    if (!stored.rows.length) return res.status(401).json({ error: 'Invalid refresh token' });
    const { accessToken, refreshToken: newRefresh } = genTokens(decoded.userId);
    await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    await pool.query('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, NOW() + INTERVAL \'30 days\')', [decoded.userId, newRefresh]);
    res.json({ accessToken, refreshToken: newRefresh });
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
  res.json({ message: 'Logged out' });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  const result = await pool.query(
    'SELECT id, fullname, email, phone, role, status, activated, referral_code, wallet_balance, total_earnings, rank, last_login, created_at FROM users WHERE id = $1',
    [req.user.id]
  );
  res.json(result.rows[0]);
});

module.exports = router;
