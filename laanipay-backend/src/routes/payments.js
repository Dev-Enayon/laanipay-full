const router = require('express').Router();
const https = require('https');
const { pool } = require('../models/db');
const { authenticate } = require('../middleware/auth');
const { sendEmail, templates } = require('../utils/email');

// Verify Paystack payment
async function verifyPaystack(reference) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.paystack.co',
      path: `/transaction/verify/${reference}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { reject(new Error('Invalid response')); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

// Process referral bonuses
async function processReferralBonuses(userId) {
  const user = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
  if (!user.rows[0]?.referred_by) return;

  const bonuses = [
    { level: 1, amount: 500 },
    { level: 2, amount: 200 },
    { level: 3, amount: 100 },
  ];

  let currentId = user.rows[0].referred_by;
  for (const { level, amount } of bonuses) {
    if (!currentId) break;
    const referrer = await pool.query('SELECT * FROM users WHERE id = $1 AND activated = true', [currentId]);
    if (!referrer.rows.length) break;

    // Credit referrer
    await pool.query('UPDATE users SET wallet_balance = wallet_balance + $1, total_earnings = total_earnings + $1 WHERE id = $2', [amount, currentId]);
    await pool.query('INSERT INTO transactions (user_id, type, amount, description) VALUES ($1, $2, $3, $4)', [currentId, 'referral_bonus', amount, `Level ${level} referral bonus`]);
    await pool.query('UPDATE referrals SET status = $1, bonus_amount = $2, paid_at = NOW() WHERE referrer_id = $3 AND referred_id = $4', ['paid', amount, currentId, userId]);

    // Send email
    const { subject, html } = templates.referralBonus(referrer.rows[0], amount);
    await sendEmail({ to: referrer.rows[0].email, subject, html });

    // Update rank
    await updateRank(currentId);
    currentId = referrer.rows[0].referred_by;
  }
}

async function updateRank(userId) {
  const result = await pool.query('SELECT COUNT(*) FROM referrals WHERE referrer_id = $1', [userId]);
  const count = parseInt(result.rows[0].count);
  let rank = 'Marketer';
  if (count >= 500) rank = 'Diamond Director';
  else if (count >= 150) rank = 'Ruby Director';
  else if (count >= 50) rank = 'Director';
  else if (count >= 20) rank = 'Manager';
  await pool.query('UPDATE users SET rank = $1 WHERE id = $2', [rank, userId]);
}

// POST /api/payments/verify — verify Paystack and activate account
router.post('/verify', authenticate, async (req, res) => {
  const { reference } = req.body;
  if (!reference) return res.status(400).json({ error: 'Payment reference required' });

  try {
    // Check if already processed
    const existing = await pool.query('SELECT * FROM payments WHERE reference = $1', [reference]);
    if (existing.rows.length) {
      if (existing.rows[0].status === 'success') {
        return res.json({ message: 'Payment already processed', activated: true });
      }
    }

    // For demo references, skip Paystack verification
    let verified = false;
    let amount = 0;

    if (reference.startsWith('DEMO_')) {
      verified = true;
      amount = 1500;
    } else {
      const paystackRes = await verifyPaystack(reference);
      if (paystackRes.data?.status === 'success' && paystackRes.data?.amount >= parseInt(process.env.ACTIVATION_AMOUNT || '150000')) {
        verified = true;
        amount = paystackRes.data.amount / 100;
      }
    }

    if (!verified) return res.status(400).json({ error: 'Payment verification failed' });

    // Save payment
    await pool.query(`
      INSERT INTO payments (user_id, type, amount, reference, status)
      VALUES ($1, 'activation', $2, $3, 'success')
      ON CONFLICT (reference) DO UPDATE SET status = 'success'
    `, [req.user.id, amount, reference]);

    // Activate user
    await pool.query('UPDATE users SET activated = true, activation_ref = $1, activated_at = NOW() WHERE id = $2', [reference, req.user.id]);

    // Add referral record
    const user = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (user.rows[0].referred_by) {
      await pool.query(`
        INSERT INTO referrals (referrer_id, referred_id, level)
        VALUES ($1, $2, 1) ON CONFLICT DO NOTHING
      `, [user.rows[0].referred_by, req.user.id]);
      await processReferralBonuses(req.user.id);
    }

    // Send activation email
    const { subject, html } = templates.activated(user.rows[0]);
    await sendEmail({ to: user.rows[0].email, subject, html });

    res.json({ message: 'Account activated successfully!', activated: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Payment processing failed' });
  }
});

// GET /api/payments/history — user payment history
router.get('/history', authenticate, async (req, res) => {
  const result = await pool.query('SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]);
  res.json(result.rows);
});

// POST /api/payments/contribute — pay monthly contribution
router.post('/contribute', authenticate, async (req, res) => {
  const { plan, reference } = req.body;
  if (!plan || !reference) return res.status(400).json({ error: 'Plan and reference required' });

  const amounts = { starter: 1000, growth: 2000, premium: 5000 };
  const amount = amounts[plan];
  if (!amount) return res.status(400).json({ error: 'Invalid plan' });

  const now = new Date();
  try {
    await pool.query(`
      INSERT INTO contributions (user_id, plan, amount, month, year, status, payment_ref, paid_at)
      VALUES ($1, $2, $3, $4, $5, 'paid', $6, NOW())
    `, [req.user.id, plan, amount, now.getMonth() + 1, now.getFullYear(), reference]);

    await pool.query('INSERT INTO transactions (user_id, type, amount, description, reference) VALUES ($1, $2, $3, $4, $5)', [req.user.id, 'contribution', amount, `${plan} plan contribution`, reference]);

    res.json({ message: 'Contribution recorded successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to record contribution' });
  }
});

module.exports = router;
