'use strict';
const $ = id => document.getElementById(id);
let users = [];
async function api(url, options={}) {
  const response = await fetch(url, { credentials:'same-origin', ...options, headers:{'Content-Type':'application/json', ...(options.headers||{})} });
  const data = await response.json().catch(()=>({}));
  if (response.status === 401) { location.replace('/login'); throw new Error('សូមចូលគណនីម្តងទៀត'); }
  if (response.status === 403) { location.replace('/'); throw new Error('គ្មានសិទ្ធិ Admin'); }
  if (!response.ok || data.ok === false) throw new Error(data.error || 'មិនអាចភ្ជាប់ Server បាន');
  return data;
}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderUsers(){
 const q=$('search').value.trim().toLowerCase();
 const rows=users.filter(u=>[u.id,u.name,u.email,u.username].some(v=>String(v??'').toLowerCase().includes(q)));
 $('users-body').innerHTML=rows.length?rows.map(u=>'<tr><td>#'+esc(u.id)+'</td><td>'+esc(u.name||'—')+'</td><td>'+esc(u.email||'—')+'</td><td>'+esc(u.username)+'</td><td><small>'+esc(new Date(u.created_at).toLocaleDateString())+'</small></td><td><button class="btn danger" data-delete="'+esc(u.id)+'" type="button">លុប</button></td></tr>').join(''):'<tr><td colspan="6" class="empty">រកមិនឃើញគណនី</td></tr>';
}
async function load(){
 $('notice').textContent='កំពុងធ្វើបច្ចុប្បន្នភាព...';$('notice').className='';
 try{
  const [overview,list]=await Promise.all([api('/api/admin/overview'),api('/api/users')]);
  $('users-total').textContent=overview.stats.users.total.toLocaleString();
  $('users-new').textContent='គណនីថ្មី ៧ ថ្ងៃចុងក្រោយ: '+overview.stats.users.new_week;
  $('projects-total').textContent=overview.stats.projects.toLocaleString();
  $('skills-total').textContent=overview.stats.skills.toLocaleString();
  users=list.items||[];renderUsers();$('notice').textContent='ទិន្នន័យបានធ្វើបច្ចុប្បន្នភាព';
 }catch(e){$('notice').textContent=e.message;$('notice').className='error';}
}
$('search').addEventListener('input',renderUsers);$('refresh').addEventListener('click',load);
$('users-body').addEventListener('click',async e=>{const btn=e.target.closest('[data-delete]');if(!btn)return;const id=btn.dataset.delete;if(!confirm('តើអ្នកប្រាកដថាចង់លុបគណនី #'+id+' ជាអចិន្ត្រៃយ៍មែនទេ?'))return;btn.disabled=true;try{await api('/api/users/'+encodeURIComponent(id),{method:'DELETE'});users=users.filter(u=>String(u.id)!==id);renderUsers();$('notice').textContent='បានលុបគណនី #'+id;}catch(err){$('notice').textContent=err.message;$('notice').className='error';btn.disabled=false;}});
$('logout').addEventListener('click',async()=>{try{await api('/api/auth/logout',{method:'POST',body:'{}'});}finally{location.replace('/login');}});
load();