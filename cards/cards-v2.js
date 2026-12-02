'use strict';
const base = new URL('.', document.currentScript.src);
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL = s => { try { const u = new URL(s); return u.protocol === 'https:' ? u.href : '#'; } catch {return '#';} };
const fmt = v => v === null || v === undefined || v === '' ? 'Not reported' : String(v);
const money = v => typeof v === 'number' ? '৳' + v.toLocaleString('en-BD') : fmt(v);
const percent = v => typeof v === 'number' ? v + '%' : fmt(v);
const fields = {fees:'Fees & charges',rates_limits:'Rates & limits',travel_perks:'Travel & rewards',card_type:'Card type & eligibility',other:'Other facilities'};
let cards=[], offers=[], issuers=[], selected=new Set(), bank='All banks', query='', category='All', page=document.body.dataset.page, visible=24, filterOffer='all';
const data = async name => { const r=await fetch(new URL('data/'+name+'.json',base), {cache:'no-store'}); if(!r.ok)throw Error(name+' could not load'); return r.json(); };
const today = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const bankKey = s => String(s||'').toLowerCase().replace(/\b(plc|limited|ltd|bank)\b/g,'').replace(/[^a-z0-9]/g,'');
const matchBank = name => bank==='All banks'||bankKey(name)===bankKey(bank);
const isExpired = o => Boolean(o.endDate && o.endDate < today());
const isBankVerified = o => o.status==='verified' && !isExpired(o) && (!o.startDate || o.startDate<=today());
const offerLabel = o => isExpired(o)?'Expired':o.status==='verified'?'Bank-source checked':o.status==='reference_conflict'?'Conflicting validity — check source':'Third-party reference — verify';
const officialLink = (source, label='View source ↗') => safeURL(source)!=='#' ? `<a class="btn alt" href="${esc(safeURL(source))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : '';
function init(){Promise.all([data('cards'),data('offers'),data('issuers')]).then(([c,o,i])=>{
 cards=c.cards||[]; offers=o.offers||[]; issuers=i.issuers||[];
 $('#metricBanks').textContent=issuers.length; $('#metricCards').textContent=cards.length;
 $('#metricOffers').textContent=offers.filter(isBankVerified).length;
 fillBanks(); bind(); render();
}).catch(e=>{ $('#results').innerHTML=`<div class="empty">Could not load card data: ${esc(e.message)}. Check uploaded JSON files.</div>`; });}
function fillBanks(){const names=[...new Set([...issuers.map(i=>i.name),...cards.map(c=>c.bank)])].sort((a,b)=>a.localeCompare(b));$('#bank').innerHTML='<option value="All banks">All banks</option>'+names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');}
function bind(){
 $('#search').addEventListener('input',e=>{query=e.target.value.toLowerCase().trim();visible=24;render();});
 $('#bank').addEventListener('change',e=>{bank=e.target.value;visible=24;render();});
 $$('[data-cat]').forEach(b=>b.onclick=()=>{category=b.dataset.cat;visible=24;$$('[data-cat]').forEach(x=>x.classList.toggle('active',x===b));render();});
 $('#clear')?.addEventListener('click',()=>{bank='All banks';query='';category='All';visible=24;$('#bank').value=bank;$('#search').value='';$$('[data-cat]').forEach(x=>x.classList.toggle('active',x.dataset.cat==='All'));render();});
 $('#issuerSearch')?.addEventListener('input',renderIssuers);
 $('#issuerResults')?.addEventListener('click',e=>{let b=e.target.closest('[data-bank]');if(!b)return;bank=b.dataset.bank;$('#bank').value=bank;visible=24;render();$('#filters')?.scrollIntoView({behavior:'smooth',block:'start'});});
 $('#results').addEventListener('click',e=>{
  const cmp=e.target.closest('[data-compare]');if(cmp){let id=cmp.dataset.compare;if(selected.has(id))selected.delete(id);else if(selected.size<3)selected.add(id);render();return;}
  const detail=e.target.closest('[data-details]');if(detail)openDetails(detail.dataset.details);
 });
 $('#compareAction')?.addEventListener('click',showComparison);
 $('#resetCompare')?.addEventListener('click',()=>{selected.clear();render();});
 $('#loadMore')?.addEventListener('click',()=>{visible+=24;renderCards();});
 $('#closeCardDialog')?.addEventListener('click',()=>$('#cardDialog')?.close());
 $('#cardDialog')?.addEventListener('click',e=>{if(e.target.id==='cardDialog')e.target.close();});
 if(page==='offers'){$('#filters .heading')?.insertAdjacentHTML('beforeend',`<select class="offer-status" id="offerStatus" aria-label="Offer verification"><option value="all">All non-expired offers</option><option value="verified">Bank-source checked only</option><option value="reference">Third-party references</option><option value="expired">Expired offers</option></select>`);$('#offerStatus').addEventListener('change',e=>{filterOffer=e.target.value;renderOffers();});}
}
function render(){if(page==='offers')renderOffers();else renderCards();renderIssuers();}
function renderOffers(){let arr=offers.filter(o=>matchBank(o.bank)&&(category==='All'||o.category===category)&&[o.bank,o.merchant,o.title,o.description,o.eligibleCards].join(' ').toLowerCase().includes(query)).filter(o=>filterOffer==='expired'?isExpired(o):filterOffer==='verified'?isBankVerified(o):filterOffer==='reference'?!isExpired(o)&&o.status!=='verified':!isExpired(o));
 $('#count').textContent=arr.length+' matching offers / references';
 $('#results').innerHTML=arr.length?arr.map(o=>`<article class="tile"><div class="tilebody"><div class="kicker">${esc(o.bank)} · ${esc(o.merchant)}</div><h3>${esc(o.title)}</h3><div class="offer-label ${isBankVerified(o)?'source-verified':'source-reference'}">${esc(offerLabel(o))}</div><span class="pill">${esc(o.category||'Offer')}</span>${o.benefit?`<div class="offer-benefit">${esc(o.benefit)}</div>`:''}<p class="desc">${esc(o.description||'Terms available from source.')}</p>${o.eligibleCards?`<p class="meta"><b>Eligible:</b> ${esc(o.eligibleCards)}</p>`:''}<div class="meta"><span>End date: ${esc(o.endDate||'Not confirmed')}</span><span>Checked: ${esc(o.verifiedAt||'Not verified')}</span></div>${officialLink(o.source,'Read source & terms ↗')}</div></article>`).join(''):'<div class="empty">No offers match these filters. Third-party claims are not independently verified.</div>';
}
function artwork(c){
 // No artwork is represented as an actual bank card without image reuse permission.
 return `<div class="art art-neutral"><div class="art-bank">${esc(c.bank)}</div><div class="art-product">${esc(c.network||'Credit card')} <span>•</span> ${esc(c.tier||'')}</div><div class="art-note">Product artwork unavailable</div></div>`;
}
function renderCards(){const arr=cards.filter(c=>matchBank(c.bank)&&(category==='All'||(c.categories||[]).includes(category))&&[c.bank,c.name,c.network,c.tier].join(' ').toLowerCase().includes(query));
 $('#count').textContent=`${arr.length} cards · ${Math.min(visible,arr.length)} shown`;
 $('#results').innerHTML=arr.length?arr.slice(0,visible).map(c=>`<article class="tile">${artwork(c)}<div class="tilebody"><div class="kicker">${esc(c.bank)}</div><h3>${esc(c.name)}</h3><span class="pill">${esc(c.network||'Network unreported')} · ${esc(c.tier||'Tier unspecified')}</span><div class="facts"><div><small>Annual fee (reference)</small><b>${esc(money(c.annualFee))}</b></div><div><small>Interest (reference)</small><b>${esc(percent(c.interestRate))}</b></div><div><small>Detail groups</small><b>${Object.values(c.details||{}).filter(x=>x&&Object.keys(x).length).length} / 5</b></div><div><small>Data status</small><b>${c.detailStatus==='extracted'?'Extracted':'Listing only'}</b></div></div><div class="buttons"><button type="button" class="btn alt" data-details="${esc(c.id)}">View details</button><button type="button" class="btn" data-compare="${esc(c.id)}">${selected.has(c.id)?'✓ Selected':'+ Compare'}</button></div></div></article>`).join(''):'<div class="empty">No cards found for these filters.</div>';
 $('#selectionCount').textContent=selected.size+' of 3 selected';$('#compareAction').disabled=selected.size<2;$('#comparetray').classList.toggle('hidden',selected.size===0);$('#loadMore')?.classList.toggle('hidden',visible>=arr.length);
}
function groupedRows(details){return Object.entries(fields).map(([key,label])=>{let pairs=Object.entries((details||{})[key]||{});return pairs.length?`<section class="detail-section"><h3>${esc(label)}</h3><div class="detail-grid">${pairs.map(([k,v])=>`<div class="detail-field"><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`).join('')}</div></section>`:'';}).join('');}
function openDetails(id){let c=cards.find(x=>x.id===id);if(!c)return;const dialog=$('#cardDialog');if(!dialog)return;
 $('#cardDialogContent').innerHTML=`<div class="detail-header"><div class="kicker">${esc(c.bank)} · ${esc(c.network||'Card')}</div><h2>${esc(c.name)}</h2><p>Extracted ${esc(c.lastChecked||'date not available')} · Third-party reference; not officially bank-verified.</p><div class="detail-summary"><span>Annual fee: <b>${esc(money(c.annualFee))}</b></span><span>Interest: <b>${esc(percent(c.interestRate))}</b></span></div>${officialLink(c.source,'Reference card detail ↗')}${c.officialSource?officialLink(c.officialSource,'Official bank page ↗'):''}</div>${groupedRows(c.details)||'<p class="empty">No detailed attributes extracted for this card.</p>'}<p class="detail-disclaimer">Source details can be incomplete or outdated. Confirm costs, eligibility and benefits with the issuer before making a decision.</p>`;
 dialog.showModal();
}
function renderIssuers(){const target=$('#issuerResults');if(!target)return;const q=($('#issuerSearch')?.value||'').toLowerCase();const filtered=issuers.filter(i=>i.name.toLowerCase().includes(q));$('#issuerCount').textContent=filtered.length+' institutions';target.innerHTML=filtered.map(i=>{let count=cards.filter(c=>bankKey(c.bank)===bankKey(i.name)).length;return `<button class="issuer ${bankKey(bank)===bankKey(i.name)?'selected':''}" data-bank="${esc(i.name)}"><span class="monogram">${esc(i.name.slice(0,2).toUpperCase())}</span><span><b>${esc(i.name)}</b><small>${count} reference card listings</small></span></button>`;}).join('');}
function showComparison(){const chosen=cards.filter(c=>selected.has(c.id));if(chosen.length<2)return;
 let html=`<div class="heading"><h2>Compare ${chosen.length} cards</h2><button class="chip" id="closeCompare">Close ×</button></div><p class="hint">Third-party reference terms. Missing fields mean unknown, not zero or unavailable.</p><div class="comparetable"><table><thead><tr><th>Feature</th>${chosen.map(c=>`<th>${esc(c.name)}<small class="head-bank">${esc(c.bank)}</small></th>`).join('')}</tr></thead><tbody>`;
 const summary=[['Bank',c=>c.bank],['Network',c=>c.network],['Card tier',c=>c.tier],['Annual fee (BDT)',c=>money(c.annualFee)],['Purchase interest',c=>percent(c.interestRate)],['Details extracted',c=>c.detailStatus==='extracted'?'Yes':'No']];
 for(const [label,fn] of summary)html+=`<tr><td>${esc(label)}</td>${chosen.map(c=>`<td>${esc(fmt(fn(c)))}</td>`).join('')}</tr>`;
 for(const [key,groupLabel] of Object.entries(fields)){
 const keys=[...new Set(chosen.flatMap(c=>Object.keys(c.details?.[key]||{})))].sort((a,b)=>a.localeCompare(b));
 if(!keys.length)continue;
 html+=`<tr class="group-row"><th colspan="${chosen.length+1}">${esc(groupLabel)}</th></tr>`;
 for(const label of keys){html+=`<tr><td>${esc(label)}</td>${chosen.map(c=>`<td>${esc(fmt(c.details?.[key]?.[label]))}</td>`).join('')}</tr>`;}
 }
 html+=`<tr><td>Reference detail page</td>${chosen.map(c=>`<td>${officialLink(c.source,'View source ↗')}</td>`).join('')}</tr></tbody></table></div>`;
 $('#comparison').innerHTML=html;$('#comparison').classList.remove('hidden');$('#comparison').scrollIntoView({behavior:'smooth',block:'start'});$('#closeCompare').onclick=()=>$('#comparison').classList.add('hidden');
}
init();
