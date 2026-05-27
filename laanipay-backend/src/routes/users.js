const router = require('express').Router();
const { pool } = require('../models/db');
const { authenticate, requireActivation } = require('../middleware/auth');

// GET /api/users/dashboard — full dashboard stats
router.get('/dashboard', authenticate, requireActivation, async (req, res) => {
  const userId = req.user.id;
  try {
    const [user, referrals, contributions, transactions] = await Promise.all([
      pool.query('SELECT id, fullname, email, phone, role, activated, referral_code, wallet_balance, total_earnings, rank, last_login, created_at FROM users WHERE id = $1', [userId]),
      pool.query('SELECT COUNT(*) FROM referrals WHERE referrer_id = $1', [userId]),
      pool.query('SELECT * FROM contributions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6', [userId]),
      pool.query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10', [userId]),
    ]);

    res.json({
      user: user.rows[0],
      stats: {
        totalReferrals: parseInt(referrals.rows[0].count),
        walletBalance: parseFloat(user.rows[0].wallet_balance),
        totalEarnings: parseFloat(user.rows[0].total_earnings),
        rank: user.rows[0].rank,
      },
      recentContributions: contributions.rows,
      recentTransactions: transactions.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

// GET /api/users/network — MLM network info
router.get('/network', authenticate, requireActivation, async (req, res) => {
  const userId = req.user.id;
  try {
    const direct = await pool.query(`
      SELECT u.id, u.fullname, u.email, u.activated, u.rank, u.created_at
      FROM referrals r JOIN users u ON r.referred_id = u.id
      WHERE r.referrer_id = $1 AND r.level = 1
      ORDER BY r.created_at DESC LIMIT 20
    `, [userId]);

    const teamCount = await pool.query('SELECT COUNT(*) FROM referrals WHERE referrer_id = $1', [userId]);
    const referralEarnings = await pool.query('SELECT SUM(amount) FROM transactions WHERE user_id = $1 AND type = $2', [userId, 'referral_bonus']);

    res.json({
      directReferrals: direct.rows,
      teamSize: parseInt(teamCount.rows[0].count),
      referralEarnings: parseFloat(referralEarnings.rows[0].sum || 0),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load network' });
  }
});

// GET /api/users/contributions — contribution history
router.get('/contributions', authenticate, requireActivation, async (req, res) => {
  const result = await pool.query('SELECT * FROM contributions WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
  res.json(result.rows);
});

// GET /api/users/transactions — transaction history
router.get('/transactions', authenticate, async (req, res) => {
  const result = await pool.query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [req.user.id]);
  res.json(result.rows);
});

module.exports = router;
