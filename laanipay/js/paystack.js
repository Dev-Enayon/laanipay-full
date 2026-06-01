/* LaaniPay — paystack.js (Real Backend Version) */

const API = window.LAANIPAY_API || 'https://laanipay-full-snkk.onrender.com/api';

function initPayment() {
  const payBtn = document.getElementById('pay-btn');
  const demoBtn = document.getElementById('demo-pay-btn');
  if (!payBtn) return;

  const user = JSON.parse(localStorage.getItem('lp_user') || 'null');
  const token = localStorage.getItem('lp_token');
  if (!user || !token) { window.location.href = 'login.html'; return; }

  const nameDisplay = document.getElementById('user-name-display');
  const emailDisplay = document.getElementById('user-email-display');
  if (nameDisplay) nameDisplay.textContent = user.fullname;
  if (emailDisplay) emailDisplay.textContent = user.email;

  async function activateAccount(reference) {
    payBtn.disabled = true; payBtn.textContent = 'Activating...';
    if (demoBtn) demoBtn.disabled = true;
    try {
      const res = await fetch(`${API}/payments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ reference }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Activation failed');
      // Update local user
      user.activated = true;
      localStorage.setItem('lp_user', JSON.stringify(user));
      showSuccessOverlay(user.fullname, reference);
    } catch (err) {
      showToast(err.message, 'error');
      payBtn.disabled = false; payBtn.textContent = '🔐 Pay ₦1,500 with Paystack';
      if (demoBtn) demoBtn.disabled = false;
    }
  }

  payBtn.addEventListener('click', () => {
    if (typeof PaystackPop === 'undefined') {
      showToast('Paystack not loaded. Use Demo mode below.', 'warning'); return;
    }
    const handler = PaystackPop.setup({
      key: window.PAYSTACK_PUBLIC_KEY || 'pk_test_xxxxxxxxxxxxxx',
      email: user.email,
      amount: 150000,
      currency: 'NGN',
      ref: 'LP_' + Date.now(),
      callback: (response) => activateAccount(response.reference),
      onClose: () => showToast('Payment cancelled', 'warning'),
    });
    handler.openIframe();
  });

  if (demoBtn) {
    demoBtn.addEventListener('click', async () => {
      showToast('Processing demo payment...', 'info');
      await new Promise(r => setTimeout(r, 1500));
      await activateAccount('DEMO_' + Date.now());
    });
  }
}

function showSuccessOverlay(name, ref) {
  const overlay = document.createElement('div');
  overlay.className = 'success-overlay';
  overlay.innerHTML = `
    <div class="success-icon">✅</div>
    <h2 style="font-size:2rem;font-weight:800;margin-bottom:0.5rem">Payment Successful!</h2>
    <p style="color:rgba(255,255,255,0.6);margin-bottom:0.5rem">Welcome to LaaniPay, <strong>${name.split(' ')[0]}</strong>!</p>
    <p style="color:rgba(255,255,255,0.4);font-size:0.8rem;margin-bottom:2rem">Ref: ${ref}</p>
    <button onclick="window.location.href='dashboard.html'" class="btn-primary-custom">Enter Dashboard →</button>
  `;
  document.body.appendChild(overlay);
}

document.addEventListener('DOMContentLoaded', initPayment);
