'use strict';
(() => {
  const $ = id => document.getElementById(id);
  let mode = 'login';
  const copy = {
    login: { subtitle: 'សូមចូលគណនីដើម្បីបន្ត', button: 'ចូលគណនី', google: 'បន្តជាមួយ Google', auto: 'current-password' },
    register: { subtitle: 'បង្កើតគណនី BAiCBM ថ្មី', button: 'បង្កើតគណនី', google: 'ចុះឈ្មោះជាមួយ Google', auto: 'new-password' }
  };
  function setMode(next) {
    mode = next;
    const isRegister = mode === 'register';
    $('mode-login').classList.toggle('active', !isRegister);
    $('mode-register').classList.toggle('active', isRegister);
    $('name-wrap').classList.toggle('hidden', !isRegister);
    $('subtitle').textContent = copy[mode].subtitle;
    $('submit-btn').textContent = copy[mode].button;
    $('google-label').textContent = copy[mode].google;
    $('password').setAttribute('autocomplete', copy[mode].auto);
    $('password').value = '';
    $('auth-error').textContent = '';
  }
  $('mode-login').addEventListener('click', () => setMode('login'));
  $('mode-register').addEventListener('click', () => setMode('register'));
  const params = new URLSearchParams(location.search);
  const errors = {
    google_state: 'ការផ្ទៀងផ្ទាត់ Google មិនត្រឹមត្រូវ សូមព្យាយាមម្ដងទៀត។',
    google_denied: 'អ្នកបានបោះបង់ការចូលតាម Google។',
    google_failed: 'មិនអាចចូលតាម Google បានទេ សូមពិនិត្យការកំណត់ OAuth។'
  };
  if (errors[params.get('error')]) $('auth-error').textContent = errors[params.get('error')];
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
