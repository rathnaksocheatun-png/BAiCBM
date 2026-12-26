'use strict';
document.getElementById('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = document.getElementById('login-btn');
  const error = document.getElementById('login-error');
  btn.disabled = true;
  error.textContent = '';
  try {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: document.getElementById('username').value, password: document.getElementById('password').value })
    });
    if (r.ok) return location.replace('/');
    const d = await r.json().catch(() => ({}));
    error.textContent = d.error || 'ចូលមិនបានទេ';
  } catch (_) {
    error.textContent = 'ភ្ជាប់ទៅ Server មិនបាន';
  }
  btn.disabled = false;
});
