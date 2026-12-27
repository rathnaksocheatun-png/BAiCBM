'use strict';
const $ = id => document.getElementById(id);
let users = [], payments = [], activities = [], canManage = false;
async function api(url, options={}) {
  const response = await fetch(url, { credentials:'same-origin', ...options, headers:{'Content-Type':'application/json', ...(options.headers||{})} });
  const data = await response.json().catch(()=>({}));
  if (response.status === 401) { location.replace('/login'); throw new Error('សូមចូលគណនីម្តងទៀត'); }
  if (response.status === 403) { location.replace('/'); throw new Error('គ្មានសិទ្ធិគ្រប់គ្រង'); }
  if (!response.ok || data.ok === false) throw new Error(data.error || 'មិនអាចភ្ជាប់ Server បាន');
  return data;
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>value?new Date(value).toLocaleString():'—';
const money=p=>((Number(p.amount_minor||0)/(p.currency==='KHR'?1:100)).toLocaleString(undefined,{minimumFractionDigits:p.currency==='KHR'?0:2,maximumFractionDigits:p.currency==='KHR'?0:2})+' '+esc(p.currency));
function renderUsers(){
 const q=$('search').value.trim().toLowerCase();
 const rows=users.filter(u=>[u.id,u.name,u.email,u.username].some(v=>String(v??'').toLowerCase().includes(q)));
 $('users-body').innerHTML=rows.length?rows.map(u=>{
  const roleCell=canManage
   ? '<select class="search role-select" data-role="'+esc(u.id)+'" '+(u.id===0?'disabled':'')+'><option value="user" '+(u.role==='user'?'selected':'')+'>User</option><option value="moderator" '+(u.role==='moderator'?'selected':'')+'>Moderator</option><option value="admin" '+(u.role==='admin'?'selected':'')+'>Admin</option></select>'
   : '<span class="pill">'+esc(u.role||'user')+'</span>';
  const actions=canManage
   ? '<button class="btn small" data-save-role="'+esc(u.id)+'" '+(u.id===0?'disabled':'')+'>រក្សាទុក Role</button> <button class="btn small" data-membership="'+esc(u.id)+'" '+(u.id===0?'disabled':'')+'>Membership</button>'
   : '<small>View only</small>';
  return '<tr><td><strong>'+esc(u.name||u.username)+'</strong><br><small>'+esc(u.email||u.username)+' · #'+esc(u.id)+'</small></td><td>'+roleCell+'</td><td><span class="pill">'+esc(u.membership_plan||'free')+' · '+esc(u.membership_status||'inactive')+'</span></td><td><small>'+esc(date(u.membership_expires_at))+'</small></td><td>'+actions+'</td></tr>';
 }).join(''):'<tr><td colspan="5" class="empty">រកមិនឃើញគណនី</td></tr>';
}
function renderPayments(){
 $('payments-body').innerHTML=payments.length?payments.map(p=>{
  const pending=p.status==='pending';
  const proof=p.proof_url&&/^https:\/\//i.test(p.proof_url)?'<a href="'+esc(p.proof_url)+'" target="_blank" rel="noopener noreferrer">បើកភស្តុតាង</a>':'—';
  return '<tr><td>#'+esc(p.id)+'<br><small>'+esc(date(p.created_at))+'</small></td><td>'+esc(p.name||p.email||('User #'+p.user_id))+'<br><small>'+esc(p.email||'')+'</small></td><td>'+esc(p.plan)+'<br><small>'+esc(p.period_days)+' ថ្ងៃ</small></td><td>'+money(p)+'</td><td>'+esc(p.reference)+'<br><small>'+esc(p.payment_method)+'</small></td><td>'+proof+'</td><td><span class="pill">'+esc(p.status)+'</span><br>'+(pending?'<button class="btn small success" data-payment="approved" data-id="'+esc(p.id)+'">អនុម័ត</button> <button class="btn small danger" data-payment="rejected" data-id="'+esc(p.id)+'">បដិសេធ</button>':'<small>'+esc(p.review_note||'បានពិនិត្យ')+'</small>')+'</td></tr>';
 }).join(''):'<tr><td colspan="7" class="empty">មិនទាន់មានការទូទាត់</td></tr>';
}
function renderActivity(){
 $('activity-body').innerHTML=activities.length?activities.map(a=>'<tr><td><small>'+esc(date(a.created_at))+'</small></td><td>'+esc(a.actor)+'</td><td>'+esc(a.action)+'</td><td>'+esc(a.target)+'</td><td><small>'+esc(JSON.stringify(a.details||{}))+'</small></td></tr>').join(''):'<tr><td colspan="5" class="empty">មិនទាន់មានសកម្មភាព</td></tr>';
}
async function load(){
 $('notice').textContent='កំពុងធ្វើបច្ចុប្បន្នភាព...';$('notice').className='';
 try{
  const [overview,list,pay,logs]=await Promise.all([api('/api/admin/overview'),api('/api/users'),api('/api/admin/payments'),api('/api/admin/activity')]);
  $('users-total').textContent=overview.stats.users.total.toLocaleString();
  $('users-new').textContent='គណនីថ្មី ៧ ថ្ងៃចុងក្រោយ: '+overview.stats.users.new_week;
  $('projects-total').textContent=overview.stats.projects.toLocaleString();
  $('skills-total').textContent=overview.stats.skills.toLocaleString();
  $('payments-pending').textContent=overview.stats.pendingPayments.toLocaleString();
  users=list.items||[];canManage=Boolean(list.canManage);payments=pay.items||[];activities=logs.items||[];
  renderUsers();renderPayments();renderActivity();$('notice').textContent='ទិន្នន័យបានធ្វើបច្ចុប្បន្នភាព';
 }catch(e){$('notice').textContent=e.message;$('notice').className='error';}
}
$('search').addEventListener('input',renderUsers);
$('refresh').addEventListener('click',load);
$('users-body').addEventListener('click',async e=>{
 const roleBtn=e.target.closest('[data-save-role]');
 if(roleBtn){
  const id=roleBtn.dataset.saveRole,role=$('users-body').querySelector('[data-role="'+id+'"]').value;
  roleBtn.disabled=true;try{await api('/api/users/'+id+'/role',{method:'PATCH',body:JSON.stringify({role})});$('notice').textContent='បានកែតួនាទីគណនី #'+id;await load();}catch(err){$('notice').textContent=err.message;$('notice').className='error';roleBtn.disabled=false;}return;
 }
 const memberBtn=e.target.closest('[data-membership]');
 if(memberBtn){
  const id=memberBtn.dataset.membership,who=users.find(u=>String(u.id)===id);
  const plan=prompt('Membership plan (ឧ. starter, pro):',who?.membership_plan||'starter');if(plan===null)return;
  const status=prompt('Status: active, inactive, suspended',who?.membership_status||'active');if(status===null)return;
  const days=Number(prompt('រយៈពេលជាថ្ងៃ (1-730):','30'));if(!Number.isInteger(days)||days<1||days>730){alert('រយៈពេលមិនត្រឹមត្រូវ');return;}
  memberBtn.disabled=true;try{await api('/api/users/'+id+'/membership',{method:'PATCH',body:JSON.stringify({plan,status,period_days:days})});$('notice').textContent='បានធ្វើបច្ចុប្បន្នភាព Membership';await load();}catch(err){$('notice').textContent=err.message;$('notice').className='error';memberBtn.disabled=false;}return;
 }
});
$('payments-body').addEventListener('click',async e=>{
 const btn=e.target.closest('[data-payment]');if(!btn)return;
 const status=btn.dataset.payment,id=btn.dataset.id;
 if(!confirm((status==='approved'?'អនុម័ត':'បដិសេធ')+' ការទូទាត់ #'+id+' មែនទេ?'))return;
 const note=prompt('កំណត់ចំណាំ (អាចទុកទទេ):','')??null;if(note===null)return;
 btn.disabled=true;
 try{await api('/api/admin/payments/'+id,{method:'PATCH',body:JSON.stringify({status,note})});$('notice').textContent='បានរក្សាទុកលទ្ធផល Payment #'+id;await load();}
 catch(err){$('notice').textContent=err.message;$('notice').className='error';btn.disabled=false;}
});
$('logout').addEventListener('click',async()=>{try{await api('/api/auth/logout',{method:'POST',body:'{}'});}finally{location.replace('/login');}});
load();