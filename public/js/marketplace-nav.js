'use strict';
document.addEventListener('click',function(e){
 const button=e.target.closest('.nav-btn[data-tab]');
 if(!button)return;
 const tab=button.dataset.tab;
 if(tab==='skill-claude'||tab==='skill-gemini'){
   e.preventDefault();e.stopImmediatePropagation();
   location.href='/skills-store?platform='+(tab==='skill-gemini'?'gemini':'claude');
 }
},true);