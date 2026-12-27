'use strict';
const $=id=>document.getElementById(id);
$('membership-form').addEventListener('submit',async e=>{
 e.preventDefault();const btn=$('submit'),notice=$('notice');btn.disabled=true;notice.className='notice';notice.textContent='កំពុងដាក់ស្នើ...';
 const currency=$('currency').value,raw=Number($('amount').value);
 const amount_minor=Math.round(currency==='KHR'?raw:raw*100);
 const payload={plan:$('plan').value.trim().toLowerCase(),period_days:Number($('period').value),amount_minor,currency,payment_method:$('method').value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g,'_').replace(/^_+|_+$/g,''),reference:$('reference').value.trim(),proof_url:$('proof').value.trim()};
 try{
  const response=await fetch('/api/membership/payments',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){location.replace('/login');return;}
  if(!response.ok||!data.ok)throw new Error(data.error||'មិនអាចដាក់ស្នើបានទេ');
  notice.textContent='បានដាក់ស្នើជោគជ័យ។ លេខសំណើ #'+data.item.id+' កំពុងរង់ចាំ Admin ពិនិត្យ។';$('membership-form').reset();$('period').value='30';
 }catch(err){notice.textContent=err.message;notice.className='notice error';}
 finally{btn.disabled=false;}
});