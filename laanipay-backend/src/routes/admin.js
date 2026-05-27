const router = require('express').Router();
const { pool } = require('../models/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

router.use(authenticate, requireAdmin);

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const [total, activated, revenue, contributions, referrals] = await Promise.all([
      pool.query("SELECT COUNT(*) FROM users WHERE role = 'user'"),
      pool.query("SELECT COUNT(*) FROM users WHERE activated = true AND role = 'user'"),
      pool.query("SELECT COALESCE(SUM(amount),0) as total FROM payments WHERE status = 'success'"),
      pool.query("SELECT COALESCE(SUM(amount),0) as total FROM contributions WHERE status = 'paid'"),
      pool.query("SELECT COUNT(*) FROM referrals"),
    ]);
    res.json({
      totalUsers:     parseInt(total.rows[0].count),
      activatedUsers: parseInt(activated.rows[0].count),
      totalRevenue:   parseFloat(revenue.rows[0].total),
      contributionRevenue: parseFloat(contributions.rows[0].total),
      totalReferrals: parseInt(referrals.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  const { page = 1, limit = 20, search = '' } = req.query;
  const offset = (page - 1) * limit;
  try {
    const result = await pool.query(`
      SELECT id, fullname, email, phone, role, status, activated, rank,
        wallet_balance, total_earnings, referral_code, last_login, created_at
      FROM users
      WHERE role = 'user' AND (fullname ILIKE $1 OR email ILIKE $1)
      ORDER BY created_at DESC LIMIT $2 OFFSET $3
    `, [`%${search}%`, limit, offset]);
    const count = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'user' AND (fullname ILIKE $1 OR email ILIKE $1)", [`%${search}%`]);
    res.json({ users: result.rows, total: parseInt(count.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// PUT /api/admin/users/:id/status
router.put('/users/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  await pool.query('UPDATE users SET status = $1 WHERE id = $2 AND role = $3', [status, req.params.id, 'user']);
  res.json({ message: `User ${status}` });
});

// GET /api/admin/payments
router.get('/payments', async (req, res) => {
  const result = await pool.query(`
    SELECT p.*, u.fullname, u.email FROM payments p
    JOIN users u ON p.user_id = u.id
    ORDER BY p.created_at DESC LIMIT 50
  `);
  res.json(result.rows);
});

module.exports = router;
