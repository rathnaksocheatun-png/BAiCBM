'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const KEY_ITEMS = ['baicbm_claude_key', 'baicbm_gemini_key'];
  const toLogin = () => location.replace('/login');

  async function api(path, options) {
    const r = await fetch(path, options);
    if (r.status === 401) { toLogin(); throw new Error('login required'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'បរាជ័យ');
    return d;
  }

  $('btn-logout').addEventListener('click', async () => {
    // API keys saved in this browser must not stay behind for the next person.
    try { KEY_ITEMS.forEach(k => localStorage.removeItem(k)); } catch (_) {}
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    toLogin();
  });

  async function loadUsers() {
    const list = $('user-list');
    const { items } = await api('/api/users');
    list.textContent = items.length ? '' : 'មិនទាន់មានអ្នកប្រើទេ';
    items.forEach(u => {
      const row = document.createElement('div');
      row.className = 'tile flex items-center justify-between gap-2';
      const name = document.createElement('span');
      name.textContent = u.username;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn';
      del.textContent = 'លុប';
      del.addEventListener('click', async () => {
        if (!confirm(`លុបអ្នកប្រើ "${u.username}"?`)) return;
        try { await api(`/api/users/${u.id}`, { method: 'DELETE' }); await loadUsers(); }
        catch (e) { showToast(e.message, 'warn'); }
      });
      row.append(name, del);
      list.appendChild(row);
    });
  }

  $('btn-add-user').addEventListener('click', async () => {
    try {
      await api('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: $('new-user-name').value, password: $('new-user-pass').value })
      });
      $('new-user-name').value = $('new-user-pass').value = '';
      showToast('បានបន្ថែមអ្នកប្រើ', 'ok');
      await loadUsers();
    } catch (e) { showToast(e.message, 'warn'); }
  });

  async function loadUsage() {
    try {
      const { minute, day } = await api('/api/usage');
      $('usage-day').textContent = `នៅសល់ ${day.remaining} / ${day.max}`;
      $('usage-bar').style.width = `${(day.remaining / day.max) * 100}%`;
      $('usage-min').textContent = `ក្នុងមួយនាទី៖ ${minute.remaining} / ${minute.max}`;
      $('usage-reset').textContent = day.resetSec
        ? `Reset ក្នុង ${Math.floor(day.resetSec / 3600)}h ${Math.ceil((day.resetSec % 3600) / 60) % 60}m` : '';
    } catch (_) { $('usage-day').textContent = 'មិនអាចអានបាន'; }
  }
  window.loadUsage = loadUsage;
  loadUsage();
  setInterval(() => { if (!document.hidden) loadUsage(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadUsage(); });

  api('/api/auth/me').then(({ user }) => {
    const bar = $('cloud-sync-bar');
    if (bar && !document.getElementById('membership-link')) {
      const link = document.createElement('a');
      link.id = 'membership-link';
      link.href = '/membership';
      link.className = 'btn';
      link.textContent = 'Membership';
      bar.insertBefore(link, $('btn-logout'));
    }
    if (!user.staff) return;
    const usersCard = $('users-card');
    if (usersCard) usersCard.classList.remove('hidden');
    if (bar && !document.getElementById('admin-dashboard-link')) {
      const link = document.createElement('a');
      link.id = 'admin-dashboard-link';
      link.href = '/admin';
      link.className = 'btn';
      link.textContent = 'គ្រប់គ្រង Admin';
      bar.insertBefore(link, $('btn-logout'));
    }
    if (bar && user.admin && !document.getElementById('admin-skills-link')) {
      const link = document.createElement('a');
      link.id = 'admin-skills-link';
      link.href = '/admin/skills';
      link.className = 'btn';
      link.textContent = 'គ្រប់គ្រង Skills';
      bar.insertBefore(link, $('btn-logout'));
    }
    return loadUsers();
  }).catch(e => {
    const list = $('user-list');
    if (list) list.textContent = e.message;
  });
})();
