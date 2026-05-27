const { pool } = require('./db');
const bcrypt = require('bcryptjs');

async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        fullname VARCHAR(200) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        phone VARCHAR(30),
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
        activated BOOLEAN DEFAULT FALSE,
        activation_ref VARCHAR(200),
        activated_at TIMESTAMPTZ,
        referral_code VARCHAR(50) UNIQUE,
        referred_by UUID REFERENCES users(id) ON DELETE SET NULL,
        wallet_balance NUMERIC(15,2) DEFAULT 0,
        total_earnings NUMERIC(15,2) DEFAULT 0,
        rank VARCHAR(50) DEFAULT 'Marketer',
        last_login TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Referrals table
    await client.query(`
      CREATE TABLE IF NOT EXISTS referrals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        referrer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        referred_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        level INTEGER NOT NULL DEFAULT 1,
        bonus_amount NUMERIC(12,2) DEFAULT 0,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Payments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        reference VARCHAR(200) UNIQUE NOT NULL,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
        paystack_data JSONB,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Contributions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS contributions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan VARCHAR(20) NOT NULL CHECK (plan IN ('starter', 'growth', 'premium')),
        amount NUMERIC(12,2) NOT NULL,
        month INTEGER NOT NULL,
        year INTEGER NOT NULL,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'missed')),
        payment_ref VARCHAR(200),
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Earnings / transactions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        description TEXT,
        reference VARCHAR(200),
        status VARCHAR(20) DEFAULT 'completed',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Refresh tokens
    await client.query(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Indexes
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
      CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id);
      CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
      CREATE INDEX IF NOT EXISTS idx_contributions_user ON contributions(user_id);
      CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
    `);

    await client.query('COMMIT');
    console.log('✅ Database tables created');

    // Seed admin
    const existing = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (existing.rows.length === 0) {
      const email    = process.env.ADMIN_EMAIL    || 'admin@laanipay.com';
      const password = process.env.ADMIN_PASSWORD || 'Admin@2024!';
      const fullname = process.env.ADMIN_FULLNAME || 'LaaniPay Admin';
      const hash = await bcrypt.hash(password, 12);
      await pool.query(`
        INSERT INTO users (fullname, email, password_hash, role, status, activated, referral_code)
        VALUES ($1, $2, $3, 'admin', 'active', true, 'ADMIN001')
      `, [fullname, email, hash]);
      console.log(`✅ Admin created → ${email}`);
    }

  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('❌ DB init error:', err.message);
  } finally {
    client.release();
  }
}

module.exports = { initDatabase };
