/* LaaniPay — dashboard.js (Real Backend Version) */

const API = window.LAANIPAY_API || 'https://laanipay-full-snkk.onrender.com/api';
const getToken = () => localStorage.getItem('lp_token');
const getUser  = () => JSON.parse(localStorage.getItem('lp_user') || 'null');

async function apiGet(path) {
  const res = await fetch(`${API}${path}`, { headers: { 'Authorization': `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error('Request failed');
  return res.json();
}

async function initDashboard() {
  const user = getUser();
  if (!user) { window.location.href = 'login.html'; return; }
  if (!user.activated) { window.location.href = 'payment.html'; return; }

  try {
    const data = await apiGet('/users/dashboard');
    const { stats } = data;

    const el = (id) => document.getElementById(id);
    if (el('dash-balance'))  el('dash-balance').textContent  = '₦' + parseFloat(stats.walletBalance  || 0).toLocaleString();
    if (el('dash-earnings')) el('dash-earnings').textContent = '₦' + parseFloat(stats.totalEarnings  || 0).toLocaleString();
    if (el('dash-referrals'))el('dash-referrals').textContent = stats.totalReferrals || 0;
    if (el('dash-join-date'))el('dash-join-date').textContent = new Date(data.user.created_at).toLocaleDateString('en-NG', { day:'numeric', month:'short', year:'numeric' });

    // Referral link
    const refLink = el('referral-link');
    if (refLink) refLink.value = `${window.location.origin}/signup.html?ref=${data.user.referral_code}`;

    const copyBtn = el('copy-ref');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(refLink.value).then(() => {
          showToast('Referral link copied!', 'success');
          copyBtn.textContent = 'Copied!';
          setTimeout(() => copyBtn.textContent = 'Copy', 2000);
        });
      });
    }

    // Recent transactions
    if (data.recentTransactions?.length) {
      const txList = el('tx-list');
      if (txList) {
        txList.innerHTML = data.recentTransactions.map(tx => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:0.75rem 0;border-bottom:1px solid var(--border);">
            <div>
              <div style="font-size:0.88rem;font-weight:600;">${tx.description || tx.type}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);">${new Date(tx.created_at).toLocaleDateString('en-NG')}</div>
            </div>
            <div style="font-weight:700;color:${tx.type.includes('bonus') ? 'var(--neon)' : '#60a5fa'};">
              +₦${parseFloat(tx.amount).toLocaleString()}
            </div>
          </div>
        `).join('');
      }
    }
  } catch (err) {
    console.error(err);
    showToast('Failed to load dashboard data', 'error');
  }
}

async function initContribution() {
  const user = getUser();
  if (!user) { window.location.href = 'login.html'; return; }
  if (!user.activated) { window.location.href = 'payment.html'; return; }

  document.querySelectorAll('.contrib-select-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const amount = btn.dataset.amount;
      const plan = btn.dataset.plan;
      showToast(`₦${parseInt(amount).toLocaleString()} ${plan} plan — payment integration coming soon!`, 'info');
    });
  });

  setTimeout(() => {
    document.querySelectorAll('.progress-bar-custom').forEach(bar => {
      bar.style.width = (bar.dataset.width || '0') + '%';
    });
  }, 500);
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('dash-balance')) initDashboard();
  if (document.querySelector('.contribution-page')) initContribution();
});
