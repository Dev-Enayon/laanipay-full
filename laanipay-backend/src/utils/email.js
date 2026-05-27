const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

const sendEmail = async ({ to, subject, html }) => {
  try {
    await transporter.sendMail({ from: `"LaaniPay" <${process.env.EMAIL_FROM}>`, to, subject, html });
  } catch (err) {
    console.error('Email error:', err.message);
  }
};

const templates = {
  welcome: (user) => ({
    subject: 'Welcome to LaaniPay Ecosystem! 🚀',
    html: `<div style="font-family:sans-serif;max-width:600px;margin:auto;background:#050505;color:#fff;padding:2rem;border-radius:12px;">
      <h1 style="color:#00ff88;">Welcome, ${user.fullname.split(' ')[0]}! 🎉</h1>
      <p style="color:rgba(255,255,255,0.7);">Your LaaniPay account has been created successfully.</p>
      <p style="color:rgba(255,255,255,0.7);">Your Referral Code: <strong style="color:#0050ff;">${user.referral_code}</strong></p>
      <p style="color:rgba(255,255,255,0.7);">Next step: Pay the ₦1,500 activation fee to unlock all features.</p>
      <a href="${process.env.FRONTEND_URL}/payment.html" style="display:inline-block;background:#0050ff;color:#fff;padding:12px 24px;border-radius:50px;text-decoration:none;font-weight:600;margin-top:1rem;">Activate Now →</a>
    </div>`
  }),
  activated: (user) => ({
    subject: 'Account Activated — LaaniPay 🎊',
    html: `<div style="font-family:sans-serif;max-width:600px;margin:auto;background:#050505;color:#fff;padding:2rem;border-radius:12px;">
      <h1 style="color:#00ff88;">You're all set, ${user.fullname.split(' ')[0]}! ✅</h1>
      <p style="color:rgba(255,255,255,0.7);">Your LaaniPay account is now fully activated.</p>
      <p style="color:rgba(255,255,255,0.7);">You now have access to MLM Platform, Monthly Contributions, and all telecom services.</p>
      <a href="${process.env.FRONTEND_URL}/dashboard.html" style="display:inline-block;background:#00ff88;color:#000;padding:12px 24px;border-radius:50px;text-decoration:none;font-weight:700;margin-top:1rem;">Enter Dashboard →</a>
    </div>`
  }),
  referralBonus: (user, amount) => ({
    subject: `You earned ₦${amount}! — LaaniPay Referral Bonus`,
    html: `<div style="font-family:sans-serif;max-width:600px;margin:auto;background:#050505;color:#fff;padding:2rem;border-radius:12px;">
      <h1 style="color:#00ff88;">💰 Referral Bonus!</h1>
      <p style="color:rgba(255,255,255,0.7);">Congratulations ${user.fullname.split(' ')[0]}! You just earned <strong style="color:#00ff88;">₦${amount}</strong> from a referral.</p>
      <a href="${process.env.FRONTEND_URL}/dashboard.html" style="display:inline-block;background:#0050ff;color:#fff;padding:12px 24px;border-radius:50px;text-decoration:none;font-weight:600;margin-top:1rem;">View Dashboard →</a>
    </div>`
  }),
};

module.exports = { sendEmail, templates };
