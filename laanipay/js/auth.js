/* ============================================================
   LaaniPay — auth.js  (Real Backend Version)
   ============================================================ */

const API = window.LAANIPAY_API || 'https://laanipay-full-snkk.onrender.com/api';

const getToken  = ()     => localStorage.getItem('lp_token');
const saveToken = (t, r) => { localStorage.setItem('lp_token', t); localStorage.setItem('lp_refresh', r); };
const clearAuth = ()     => { localStorage.removeItem('lp_token'); localStorage.removeItem('lp_refresh'); localStorage.removeItem('lp_user'); };
const getUser   = ()     => JSON.parse(localStorage.getItem('lp_user') || 'null');
const saveUser  = (u)    => localStorage.setItem('lp_user', JSON.stringify(u));

async function apiRequest(method, path, body = null, auth = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) headers['Authorization'] = `Bearer ${getToken()}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API}${path}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || data.errors?.[0]?.msg || 'Request failed');
  return data;
}

function initSignup() {
  const form = document.getElementById('signup-form');
  if (!form) return;
  const submitBtn = document.getElementById('submit-btn');
  const agreeCheck = document.getElementById('agree-terms');
  if (agreeCheck && submitBtn) {
    agreeCheck.addEventListener('change', () => {
      submitBtn.disabled = !agreeCheck.checked;
      submitBtn.style.opacity = agreeCheck.checked ? '1' : '0.5';
    });
    submitBtn.disabled = true;
    submitBtn.style.opacity = '0.5';
  }
  const passInput = document.getElementById('password');
  const passStrength = document.getElementById('pass-strength');
  if (passInput && passStrength) {
    passInput.addEventListener('input', () => {
      const v = passInput.value; let s = 0;
      if (v.length >= 8) s++; if (/[A-Z]/.test(v)) s++;
      if (/[0-9]/.test(v)) s++; if (/[^A-Za-z0-9]/.test(v)) s++;
      const labels = ['','Weak','Fair','Good','Strong'];
      const colors = ['','#ff4444','#ffaa00','#0050ff','#00ff88'];
      passStrength.textContent = labels[s] || ''; passStrength.style.color = colors[s] || '';
    });
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!agreeCheck?.checked) { showToast('Please agree to the Terms & Conditions', 'error'); return; }
    const fullname = document.getElementById('fullname').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirm-password').value;
    const referralCode = document.getElementById('referral')?.value.trim() || '';
    if (!fullname || !email || !phone || !password) { showToast('Please fill in all required fields', 'error'); return; }
    if (password !== confirm) { showToast('Passwords do not match', 'error'); return; }
    if (password.length < 8) { showToast('Password must be at least 8 characters', 'error'); return; }
    submitBtn.innerHTML = 'Creating Account...'; submitBtn.disabled = true;
    try {
      const data = await apiRequest('POST', '/auth/register', { fullname, email, phone, password, referralCode });
      saveToken(data.accessToken, data.refreshToken); saveUser(data.user);
      showToast('Account created! Redirecting... 🎉', 'success');
      setTimeout(() => window.location.href = 'payment.html', 1500);
    } catch (err) {
      showToast(err.message, 'error');
      submitBtn.innerHTML = 'Create My Account →'; submitBtn.disabled = false;
    }
  });
}

function initLogin() {
  const form = document.getElementById('login-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const btn = document.getElementById('login-btn');
    if (!email || !password) { showToast('Please enter your email and password', 'error'); return; }
    btn.textContent = 'Verifying...'; btn.disabled = true;
    try {
      const data = await apiRequest('POST', '/auth/login', { email, password });
      saveToken(data.accessToken, data.refreshToken); saveUser(data.user);
      showToast(`Welcome back, ${data.user.fullname.split(' ')[0]}! 👋`, 'success');
      setTimeout(() => { window.location.href = data.user.activated ? 'dashboard.html' : 'payment.html'; }, 1200);
    } catch (err) {
      showToast(err.message, 'error');
      btn.textContent = 'Login to Dashboard'; btn.disabled = false;
    }
  });
  const toggle = document.getElementById('toggle-password');
  const pass = document.getElementById('password');
  if (toggle && pass) {
    toggle.addEventListener('click', () => {
      pass.type = pass.type === 'password' ? 'text' : 'password';
      toggle.textContent = pass.type === 'password' ? '👁️' : '🙈';
    });
  }
}

async function logout() {
  try { await apiRequest('POST', '/auth/logout', { refreshToken: localStorage.getItem('lp_refresh') }, true); } catch {}
  clearAuth();
  showToast('Logged out', 'info');
  setTimeout(() => window.location.href = 'index.html', 800);
}

function displayUserInfo() {
  const user = getUser();
  if (!user) return;
  document.querySelectorAll('[data-user-name]').forEach(el => el.textContent = user.fullname);
  document.querySelectorAll('[data-user-first]').forEach(el => el.textContent = user.fullname.split(' ')[0]);
  document.querySelectorAll('[data-user-email]').forEach(el => el.textContent = user.email);
  document.querySelectorAll('[data-user-id]').forEach(el => el.textContent = user.id?.slice(0,8).toUpperCase());
  document.querySelectorAll('[data-user-ref]').forEach(el => el.textContent = user.referral_code || '—');
}

document.addEventListener('DOMContentLoaded', () => {
  initSignup(); initLogin(); displayUserInfo();
  document.querySelectorAll('[data-logout]').forEach(btn => {
    btn.addEventListener('click', (e) => { e.preventDefault(); logout(); });
  });
  const user = getUser();
  const guestBtns = document.getElementById('guest-btns');
  const authBtns = document.getElementById('auth-btns');
  if (guestBtns && authBtns) {
    if (user) { guestBtns.classList.add('d-none'); authBtns.classList.remove('d-none'); }
  }
});
