'use strict';
(() => {
  const $ = id => document.getElementById(id);
  let activeDeposit = null;
  let pollTimer = null;
  const fmt = (minor, currency) => currency === 'USD'
    ? (Number(minor) / 100).toFixed(2)
    : Number(minor).toLocaleString('en-US');

  async function loadWallet() {
    const response = await fetch('/api/wallet', { credentials: 'same-origin' });
    if (response.status === 401) { location.replace('/login'); return; }
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || 'មិនអាចទាញយក Wallet បាន');
    const byCurrency = Object.fromEntries((data.balances || []).map(x => [x.currency, x.balance_minor]));
    $('balances').innerHTML = ['USD','KHR'].map(currency =>
      '<div class="balance"><small>'+currency+'</small><strong>'+fmt(byCurrency[currency] || 0,currency)+'</strong></div>'
    ).join('');
    const rows = data.transactions || [];
    $('history').innerHTML = rows.length ? rows.map(x =>
      '<tr><td>'+new Date(x.created_at).toLocaleString()+'</td><td>'+(
        x.type === 'deposit' ? 'បញ្ចូលប្រាក់' : x.type
      )+'</td><td>'+fmt(x.amount_minor,x.currency)+'</td><td>'+x.currency+'</td></tr>'
    ).join('') : '<tr><td colspan="4" class="muted">មិនទាន់មានប្រតិបត្តិការ</td></tr>';
  }

  async function checkDeposit() {
    if (!activeDeposit) return;
    try {
      const response = await fetch('/api/wallet/deposits/'+activeDeposit.id, { credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'ពិនិត្យស្ថានភាពមិនបាន');
      const item = data.item;
      $('qr-status').textContent = item.qr_expired && item.verification_pending
        ? 'QR ផុតកំណត់ហើយ ប៉ុន្តែប្រព័ន្ធនៅតែពិនិត្យប្រតិបត្តិការដែលបានបង់រួចជាមួយ Bakong។ សូមកុំបង់ម្ដងទៀត។'
        : ({
          paid: 'បានបង់ប្រាក់ជោគជ័យ! Wallet ត្រូវបានបញ្ចូលប្រាក់រួចរាល់។',
          expired: 'QR ផុតកំណត់។ ប្រសិនបើអ្នកបានបង់ប្រាក់ សូមទាក់ទង Admin ដើម្បីផ្ទៀងផ្ទាត់។',
          review: 'ប្រតិបត្តិការត្រូវការការត្រួតពិនិត្យបន្ថែម។ មិនទាន់បញ្ចូលប្រាក់ទេ។',
          failed: 'ប្រតិបត្តិការបរាជ័យ។',
          pending: 'កំពុងរង់ចាំការបញ្ជាក់ពី Bakong…'
        })[item.status] || item.status;
      if (item.status !== 'pending' && !item.verification_pending) {
        clearInterval(pollTimer); pollTimer = null;
        if (item.status === 'paid') await loadWallet();
      }
    } catch (err) {
      $('qr-status').textContent = err.message;
    }
  }

  function updateAmountRules() {
    const currency = $('currency').value;
    const amount = $('amount');
    amount.min = currency === 'USD' ? '0.01' : '100';
    amount.step = currency === 'USD' ? '0.01' : '1';
    amount.placeholder = currency === 'USD' ? '0.01' : '100';
    if (amount.value && Number(amount.value) < Number(amount.min)) amount.value = '';
  }
  $('currency').addEventListener('change', updateAmountRules);
  updateAmountRules();

  $('deposit-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('create');
    const notice = $('notice');
    button.disabled = true;
    notice.className = 'notice';
    notice.textContent = 'កំពុងបង្កើត KHQR…';
    try {
      const currency = $('currency').value;
      const raw = Number($('amount').value);
      const amount_minor = Math.round(currency === 'USD' ? raw * 100 : raw);
      const response = await fetch('/api/wallet/deposits', {
        method: 'POST', credentials: 'same-origin',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({amount_minor,currency})
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'បង្កើត KHQR មិនបាន');
      activeDeposit = data.item;
      $('qr-image').src = activeDeposit.qr_image;
      $('qr-amount').textContent = fmt(activeDeposit.amount_minor, currency) + ' ' + currency;
      $('qr-expiry').textContent = 'ផុតកំណត់៖ ' + new Date(activeDeposit.expires_at).toLocaleTimeString();
      $('qrbox').classList.remove('hidden');
      $('qr-empty').classList.add('hidden');
      notice.textContent = 'KHQR បានបង្កើត។ សូមស្កេន ហើយរង់ចាំការផ្ទៀងផ្ទាត់ដោយស្វ័យប្រវត្តិ។';
      $('qr-status').textContent = 'កំពុងរង់ចាំការបង់ប្រាក់…';
      if (pollTimer) clearInterval(pollTimer);
      await checkDeposit();
      pollTimer = setInterval(checkDeposit, 5000);
    } catch (err) {
      notice.textContent = err.message;
      notice.className = 'notice error';
    } finally {
      button.disabled = false;
    }
  });

  loadWallet().catch(err => {
    $('balances').textContent = err.message;
    $('history').innerHTML = '<tr><td colspan="4">'+err.message+'</td></tr>';
  });
})();