/* Card Manager BD shared page loader. Does not block after a slow resource or failure. */
(function(){
  'use strict';
  const overlay=document.getElementById('cmPageLoader');
  if(!overlay)return;
  try{overlay.classList.toggle('cm-loading-dark',localStorage.getItem('cm-theme')==='dark')}catch(_){}
  let closed=false;
  const start=Date.now();
  const MIN_VISIBLE_MS=2000;
  const MAX_VISIBLE_MS=4000;
  function close(){
    if(closed)return;
    closed=true;
    const delay=Math.max(0,MIN_VISIBLE_MS-(Date.now()-start));
    window.setTimeout(function(){
      overlay.classList.add('cm-loading-done');
      overlay.setAttribute('aria-hidden','true');
      window.setTimeout(function(){overlay.remove()},350);
    },delay);
  }
  // Prefer full page readiness; never leave the website blocked by remote resources.
  if(document.readyState==='complete')close();
  else window.addEventListener('load',close,{once:true});
  window.setTimeout(close,MAX_VISIBLE_MS);
  window.addEventListener('pageshow',function(event){if(event.persisted)close()});
})();
