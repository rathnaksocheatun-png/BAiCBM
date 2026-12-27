'use strict';
(() => {
  const $ = id => document.getElementById(id);
  let mode = 'login';
  const copy = {
    login: { subtitle: 'សូមចូលគណនីដើម្បីបន្ត', button: 'ចូលគណនី', auto: 'current-password' },
    register: { subtitle: 'បង្កើតគណនី BAiCBM ថ្មី', button: 'បង្កើតគណនី', auto: 'new-password' }
  };
  function setMode(next) {
    mode = next;
    const isRegister = mode === 'register';
    $('mode-login').classList.toggle('active', !isRegister);
    $('mode-register').classList.toggle('active', isRegister);
    $('name-wrap').classList.toggle('hidden', !isRegister);
    $('subtitle').textContent = copy[mode].subtitle;
    $('submit-btn').textContent = copy[mode].button;
    $('password').setAttribute('autocomplete', copy[mode].auto);
    $('password').value = '';
    $('auth-error').textContent = '';
  }
  $('mode-login').addEventListener('click', () => setMode('login'));
  $('mode-register').addEventListener('click', () => setMode('register'));
  $('auth-form').addEventListener('submit', async event => {
    event.preventDefault();
    const btn = $('submit-btn');
    const error = $('auth-error');
    btn.disabled = true;
    error.textContent = '';
    const payload = { email: $('email').value.trim(), password: $('password').value };
    let endpoint = '/api/auth/login';
    if (mode === 'register') {
      payload.name = $('name').value.trim();
      endpoint = '/api/auth/register';
    }
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) return location.replace('/');
      error.textContent = data.error || 'មិនអាចបន្តបានទេ';
    } catch (_) {
      error.textContent = 'ភ្ជាប់ទៅ Server មិនបាន';
    }
    btn.disabled = false;
  });
})();
