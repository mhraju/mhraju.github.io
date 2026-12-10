'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sourceLink=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:null}catch{return null}};
const fmtMoney=n=>n==null?'Not reported':'৳'+Number(n).toLocaleString('en-BD');
const fmtPercent=n=>n==null?'Not reported':`${n}%`;
const detailGroups=[['fees','Fees & charges'],['rates_limits','Rates & limits'],['travel_perks','Travel & rewards'],['card_type','Card features'],['other','Other facilities']];
// Edit these public owner contact details before publishing if needed.
const OWNER_CONTACT = Object.freeze({
  name: 'Maksudul Hasan Raju',
  phone: '+8801772737846',
  whatsapp: '8801772737846',
  email: 'rajumaksudulhasan@gmail.com',
  facebook: 'https://www.facebook.com/maksudulhasan.raju',
  website: 'https://mhraju.github.io/'
});
const PER_PAGE = 24;
const bankSiteLink = card => {
  const value = sourceLink(card.official_source_url);
  if (!value) return null;
  const host = new URL(value).hostname.toLowerCase();
  // Never link to third-party reference directories under the guise of an issuer.
  if (['cardcompare.bd','cc.boss.bd','creditcard.bd','cardibeebd.com'].some(x => host === x || host.endsWith('.'+x))) return null;
  return value;
};
function cardTier(card) {
  const tier = `${card.tier||''} ${card.name||''}`.toLowerCase();
  // Highest product category wins when several tiers appear in one product name.
  const patterns = [['infinite',/\binfinite\b/],['world-elite',/world\s+elite/],['world',/\bworld\b/],['signature',/\bsignature\b/],['platinum',/\bplatinum\b/],['titanium',/\btitanium\b/],['diamond',/\bdiamond\b/],['gold',/\bgold\b/],['classic',/\bclassic\b|\bstandard\b/]];
  return (patterns.find(([_,re])=>re.test(tier))||['standard'])[0];
}
// Visual palette is an illustrative design choice, never an official card image.
// Select a card product's tier before using its payment network as a fallback.
function cardVisualTier(card) {
  const tier = cardTier(card);
  const identity = `${card.network||''} ${card.name||''}`.toLowerCase();
  const isAmex = /\bamex\b|american\s+express/.test(identity);
  if (!isAmex) return tier;

  const name = `${card.tier||''} ${card.name||''}`.toLowerCase();
  if (/\bcenturion\b|\bblack\b/.test(name)) return 'amex-centurion';
  if (tier !== 'standard') return tier; // Gold, Platinum etc. keep tier colors.
  if (/\bgreen\b/.test(name)) return 'amex-green';
  if (/\bsilver\b/.test(name)) return 'amex-silver';
  return 'amex-blue'; // Unknown or Blue Amex, not every Amex product.
}
function contactPanel() {
  const existing = document.querySelector('#contactPanel'); if(existing) return;
  const n=document.createElement('dialog');n.id='contactPanel';n.className='contact-dialog';n.setAttribute('aria-label','Contact site developer');
  const links=[
    ['Call',`tel:${OWNER_CONTACT.phone}`,'☎'],
    ['WhatsApp',`https://wa.me/${OWNER_CONTACT.whatsapp}`,'◉'],
    ['Email',`mailto:${OWNER_CONTACT.email}`,'✉'],
    ['Facebook',OWNER_CONTACT.facebook,'f'],
    ['Website',OWNER_CONTACT.website,'↗']
  ];
  n.innerHTML=`<div class="contact-head"><div><span class="eyebrow">ABOUT THIS WEBSITE</span><h2>Card Manager BD</h2><p>Independent credit card information project</p></div><button type="button" class="dialog-close" data-close-contact aria-label="Close contact information">✕</button></div><div class="contact-content"><h3>Developed by ${safe(OWNER_CONTACT.name)}</h3><p>Questions, corrections, feedback or partnership enquiries? Get in touch using any of the options below.</p><div class="contact-links">${links.map(([label,href,symbol])=>`<a href="${safe(href)}" ${href.startsWith('https:')?'target="_blank" rel="noopener noreferrer"':''}><span class="contact-icon">${symbol}</span><span>${label}</span><span class="contact-arrow">↗</span></a>`).join('')}</div><p class="contact-warning">This is not a bank or a financial institution. Always verify card terms with the issuer.</p></div>`;
  document.body.appendChild(n);
  n.querySelector('[data-close-contact]').addEventListener('click',()=>n.close());
  n.addEventListener('click',e=>{if(e.target===n)n.close()});
  document.querySelectorAll('[data-open-contact]').forEach(el=>el.addEventListener('click',e=>{e.preventDefault();n.showModal()}));
}

const page=document.body.dataset.page;
let cards=[],offers=[],issuers=[],cardFiltered=[],visible=PER_PAGE,selected=new Set(),tierFilter='',offerCategory='';
const dataPath=name=>'data/'+name+'.json';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Dhaka'});
function notify(t){const e=$('#toast');if(!e)return;e.textContent=t;e.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>e.classList.remove('show'),3500)}
function setupShell(){const item=$(`.main-nav [data-nav="${page}"]`);if(item)item.classList.add('active');$('#menuToggle')?.addEventListener('click',()=>{const n=$('.main-nav');n.classList.toggle('open');$('#menuToggle').setAttribute('aria-expanded',String(n.classList.contains('open')))});let dark=false;try{dark=localStorage.getItem('cm-theme')==='dark'}catch{}document.body.classList.toggle('dark',dark);const b=$('#themeToggle');if(b){b.textContent=dark?'☀':'☾';b.addEventListener('click',()=>{document.body.classList.toggle('dark');const isDark=document.body.classList.contains('dark');b.textContent=isDark?'☀':'☾';try{localStorage.setItem('cm-theme',isDark?'dark':'light')}catch{}})}const io=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>entries.forEach(x=>{if(x.isIntersecting){x.target.classList.add('visible');io.unobserve(x.target)}}),{threshold:.09}):null;$$('.reveal').forEach(el=>io?io.observe(el):el.classList.add('visible'));const d=$('#cardDialog');d?.addEventListener('click',e=>{if(e.target===d)d.close()})}
async function loadData(){const names=page==='home'?['cards','issuers','offers']:page==='compare'?['cards','issuers']:['offers'];const responses=await Promise.all(names.map(n=>fetch(dataPath(n),{cache:'no-store'})));for(let i=0;i<responses.length;i++){if(!responses[i].ok)throw Error(`${names[i]}.json returned HTTP ${responses[i].status}`);const body=await responses[i].json();if(names[i]==='cards')cards=body.cards||body;if(names[i]==='issuers')issuers=body.issuers||body;if(names[i]==='offers')offers=body.offers||body}}
function fail(e){console.error(e);const target=page==='compare'?$('#cardGrid'):page==='offers'?$('#offersGrid'):$('#homeBanks');if(target)target.innerHTML=`<div class="empty-state">Could not load data: ${safe(e.message)}. Verify the data files are uploaded to /cards/data/.</div>`}
function bankOptions(sel,list){const banks=[...new Set(list.map(x=>x.bank).filter(Boolean))].sort((a,b)=>a.localeCompare(b));sel.insertAdjacentHTML('beforeend',banks.map(n=>`<option value="${safe(n)}">${safe(n)}</option>`).join(''))}
function bankFilterFromURL(){try{return new URLSearchParams(location.search).get('bank')||''}catch{return ''}}
function detailCount(c){return detailGroups.filter(([key])=>Object.keys(c.details?.[key]||{}).length>0).length}
function listCard(c){
  const network=c.network||'Network not reported';
  const tier=cardTier(c);
  const label=tier.replace('-', ' ').replace(/\b\w/g,ch=>ch.toUpperCase());
  const image=bankSiteLink(c); // Card images are intentionally not hotlinked from reference sites.
  return `<article class="credit-tile" data-card-id="${safe(c.id)}"><div class="card-art tier-${safe(cardVisualTier(c))}" aria-label="Illustrative ${safe(label)} card color, not official product artwork"><div class="art-network">${safe(network)}</div><div class="art-card-name">${safe(c.name)}</div><div class="art-note">${safe(label)} style · Illustrative artwork</div></div><div class="credit-body"><div class="tile-bank">${safe(c.bank)}</div><h3>${safe(c.name)}</h3><div class="chip-row"><span class="mini-chip">${safe(network)}</span><span class="mini-chip tier-chip">${safe(label)}</span></div><div class="tile-facts"><div><small>Annual fee</small><strong>${fmtMoney(c.annual_fee_bdt)}</strong></div><div><small>Purchase interest</small><strong>${fmtPercent(c.interest_percent)}</strong></div></div><p class="detail-count">${detailCount(c)} / 5 detail groups · ${c.detail_status==='extracted'?'Reference details':'Details pending'}</p><div class="tile-actions"><button type="button" class="btn btn-quiet" data-detail="${safe(c.id)}">View details</button><button type="button" class="btn ${selected.has(c.id)?'btn-light':'btn-primary'}" data-select="${safe(c.id)}">${selected.has(c.id)?'✓ Selected':'+ Compare'}</button></div></div></article>`
}
function renderCards(){const q=($('#cardSearch')?.value||'').trim().toLowerCase();const bank=$('#bankSelect')?.value||'';const network=$('#networkSelect')?.value||'';const sort=$('#sortSelect')?.value||'name';cardFiltered=cards.filter(c=>(!bank||c.bank===bank)&&(!network||c.network===network)&&(!tierFilter||([c.name,c.tier].join(' ').toLowerCase().includes(tierFilter)||cardTier(c)===tierFilter))&&[c.name,c.bank,c.network,c.tier].join(' ').toLowerCase().includes(q));cardFiltered.sort((a,b)=>sort==='fee-low'?(a.annual_fee_bdt??Infinity)-(b.annual_fee_bdt??Infinity):sort==='fee-high'?(b.annual_fee_bdt??-1)-(a.annual_fee_bdt??-1):sort==='details'?detailCount(b)-detailCount(a):a.name.localeCompare(b.name));const target=$('#cardGrid');target.innerHTML=cardFiltered.length?cardFiltered.slice(0,visible).map(listCard).join(''):'<div class="empty-state">No cards matched your filters. Try another bank or search term.</div>';$('#resultsCount').textContent=`${cardFiltered.length} cards`;const more=$('#loadMore'); const remaining=Math.max(0,cardFiltered.length-visible); more.hidden=remaining===0; more.textContent=remaining?`Load ${Math.min(PER_PAGE,remaining)} more cards (${remaining} remaining) ↓`:'All matching cards shown';updateDock()}
function updateDock(){const dock=$('#compareDock');dock.hidden=selected.size===0;$('#selectionLabel').textContent=`${selected.size} of 3 cards selected`;$('#selectedNames').textContent=cards.filter(x=>selected.has(x.id)).map(x=>x.name).join(' · ')||'Choose cards to compare';$('#showComparison').disabled=selected.size<2}
function showDetails(id){const c=cards.find(x=>x.id===id);if(!c)return;const content=detailGroups.map(([key,label])=>{const entries=Object.entries(c.details?.[key]||{});return `<section class="details-group"><h3>${label} <span class="count-label">(${entries.length})</span></h3>${entries.length?`<div class="detail-grid">${entries.map(([name,v])=>`<div class="detail-pair"><small>${safe(name)}</small><strong>${safe(v)}</strong></div>`).join('')}</div>`:'<p class="detail-count">No details reported for this group.</p>'}</section>`}).join('');const link=bankSiteLink(c);$('#cardDialogBody').innerHTML=`<div class="dialog-head"><div><span class="eyebrow">${safe(c.bank)}</span><h2>${safe(c.name)}</h2><p>${safe(c.network||'Network not reported')} · Third-party reference information</p></div><button type="button" class="dialog-close" data-close-dialog aria-label="Close details">✕</button></div><div class="dialog-content"><p class="dialog-note">This data was extracted from a third-party directory. Card fees and benefits can change. Verify current values with the bank before making a decision.</p><section class="details-group"><h3>At a glance</h3><div class="detail-grid"><div class="detail-pair"><small>Annual fee</small><strong>${fmtMoney(c.annual_fee_bdt)}</strong></div><div class="detail-pair"><small>Purchase interest</small><strong>${fmtPercent(c.interest_percent)}</strong></div><div class="detail-pair"><small>Detail status</small><strong>${c.detail_status==='extracted'?'Extracted reference data':'Not yet extracted'}</strong></div></div></section>${content}${link?`<p style="margin-top:23px"><a class="btn btn-outline" href="${link}" target="_blank" rel="noopener noreferrer">Visit official bank website ↗</a></p>`:''}</div>`;$('#cardDialogBody [data-close-dialog]').onclick=()=>$('#cardDialog').close();$('#cardDialog').showModal()}
function compare(){const chosen=cards.filter(c=>selected.has(c.id));if(chosen.length<2){notify('Select at least two cards');return}const header=`<thead><tr><th>Facility / charge</th>${chosen.map(x=>`<th>${safe(x.name)}<br><small>${safe(x.bank)}</small></th>`).join('')}</tr></thead>`;const rows=[['At a glance',[['Annual fee',c=>fmtMoney(c.annual_fee_bdt)],['Purchase interest',c=>fmtPercent(c.interest_percent)],['Payment network',c=>c.network||'Not reported']]],...detailGroups.map(([key,label])=>[label,[...new Set(chosen.flatMap(c=>Object.keys(c.details?.[key]||{})))].sort().map(name=>[name,c=>c.details?.[key]?.[name]||'Not reported'])])];let body='';for(const [label,items] of rows){body+=`<tr class="group-row"><td colspan="${chosen.length+1}">${safe(label)}</td></tr>`;if(!items.length){body+=`<tr><td>Available information</td>${chosen.map(()=>'<td class="unknown">Not reported</td>').join('')}</tr>`;continue}for(const [name,getValue] of items){body+=`<tr><td>${safe(name)}</td>${chosen.map(c=>{const v=getValue(c);return `<td class="${v==='Not reported'?'unknown':''}">${safe(v)}</td>`}).join('')}</tr>`}}const table=$('#comparisonTable');table.innerHTML=`<table>${header}<tbody>${body}</tbody></table>`;$('#comparisonSection').hidden=false;$('#comparisonSection').scrollIntoView({behavior:'smooth',block:'start'})}
function setupCompare(){bankOptions($('#bankSelect'),cards);const networks=[...new Set(cards.map(c=>c.network).filter(Boolean))].sort();$('#networkSelect').insertAdjacentHTML('beforeend',networks.map(x=>`<option value="${safe(x)}">${safe(x)}</option>`).join(''));const requested=bankFilterFromURL();if(requested&&[...$('#bankSelect').options].some(x=>x.value===requested))$('#bankSelect').value=requested;for(const el of ['#cardSearch','#bankSelect','#networkSelect','#sortSelect'])$(el).addEventListener(el==='#cardSearch'?'input':'change',()=>{visible=PER_PAGE;renderCards()});$$('[data-tier]').forEach(b=>b.onclick=()=>{tierFilter=b.dataset.tier;$$('[data-tier]').forEach(x=>x.classList.toggle('active',x===b));visible=PER_PAGE;renderCards()});$('#clearFilters').onclick=()=>{$('#cardSearch').value='';$('#bankSelect').value='';$('#networkSelect').value='';$('#sortSelect').value='name';tierFilter='';$$('[data-tier]').forEach(x=>x.classList.toggle('active',x.dataset.tier===''));visible=PER_PAGE;renderCards()};$('#loadMore').onclick=()=>{visible+=PER_PAGE;renderCards()};$('#cardGrid').onclick=e=>{const view=e.target.closest('[data-detail]'),pick=e.target.closest('[data-select]');if(view)showDetails(view.dataset.detail);if(pick){const id=pick.dataset.select;if(selected.has(id))selected.delete(id);else if(selected.size>=3){notify('You can compare up to three cards');return}else selected.add(id);renderCards()}};$('#clearSelection').onclick=()=>{selected.clear();renderCards()};$('#showComparison').onclick=compare;$('#closeCompare').onclick=()=>$('#comparisonSection').hidden=true;renderCards()}
function offerActive(o){const t=today();return(!o.start_date||o.start_date<=t)&&(!o.end_date||o.end_date>=t)}
function renderOffers(){const q=($('#offerSearch')?.value||'').trim().toLowerCase(),bank=$('#offerBank').value,show=$('#offerStatus').value;let arr=offers.filter(o=>{const expired=o.end_date&&o.end_date<today();return(!bank||o.bank===bank)&&(!offerCategory||o.category===offerCategory)&&[o.title,o.bank,o.merchant,o.description].join(' ').toLowerCase().includes(q)&&(show==='all'||(show==='expired'?expired:offerActive(o)))});arr.sort((a,b)=>(a.end_date||'9999').localeCompare(b.end_date||'9999'));$('#offerCount').textContent=`${arr.length} offers`;$('#offersGrid').innerHTML=arr.length?arr.map(o=>{const official=o.status==='bank_source_checked',link=sourceLink(o.source_url),expired=o.end_date&&o.end_date<today();return `<article class="offer-tile"><div class="offer-body"><div class="tile-bank">${safe(o.bank||'Bank not identified')} · ${safe(o.merchant||'Merchant')}</div><span class="status-label ${official?'official':'reference'}">${official?'Bank-sourced terms':'Third-party reference · Verify'}</span><h3>${safe(o.title||'Untitled promotion')}</h3><p>${safe(o.description||'See the original offer terms for conditions.')}</p><div class="offer-meta"><span>${o.end_date?`${expired?'Expired':'Ends'} ${safe(o.end_date)}`:'End date not reported'}</span><span>Checked ${safe(o.last_checked||'—')}</span></div>${link?`<a class="btn btn-outline" href="${link}" target="_blank" rel="noopener noreferrer">View source & terms ↗</a>`:'<div class="detail-count">Original source unavailable</div>'}</div></article>`}).join(''):'<div class="empty-state">No offers found with these filters. Try All offers or a different bank.</div>'}
function setupOffers(){bankOptions($('#offerBank'),offers);$('#offerSearch').addEventListener('input',renderOffers);$('#offerBank').addEventListener('change',renderOffers);$('#offerStatus').addEventListener('change',renderOffers);$$('[data-offer-cat]').forEach(b=>b.onclick=()=>{offerCategory=b.dataset.offerCat;$$('[data-offer-cat]').forEach(x=>x.classList.toggle('active',x===b));renderOffers()});renderOffers()}
function setupHome(){$('#statCards').textContent=cards.length;$('#statBanks').textContent=issuers.length;$('#statDetailed').textContent=cards.filter(c=>c.detail_status==='extracted').length;$('#statOffers').textContent=offers.length;const top=[...issuers].sort((a,b)=>(b.card_count||0)-(a.card_count||0)).slice(0,8);$('#homeBanks').innerHTML=top.map(b=>`<a href="compare.html?bank=${encodeURIComponent(b.name)}" class="bank-preview"><span class="bank-logo">${safe(b.name.slice(0,2).toUpperCase())}</span><span><b>${safe(b.name)}</b><small>${b.card_count||cards.filter(c=>c.bank===b.name).length} listed cards</small></span></a>`).join('')}
setupShell();contactPanel();loadData().then(()=>{if(page==='compare')setupCompare();else if(page==='offers')setupOffers();else setupHome()}).catch(fail);


// V7 floating utilities. Store links are intentionally not the example apps
// shown in user-provided screenshots; configure YOUR app in data/site-config.json.
function cmTogglePanel(tab,panel,open){
  const value=Boolean(open); tab.setAttribute('aria-expanded',String(value));
  panel.setAttribute('aria-hidden',String(!value));panel.classList.toggle('cm-open',value);
}
function cmFloatingControls(){
  const fxTab=document.querySelector('#fxTab'),fx=document.querySelector('#fxPanel');
  const appTab=document.querySelector('#appInstallTab'),app=document.querySelector('#appInstallPanel');
  if(!fxTab||!fx||!appTab||!app)return;
  const setFx=x=>{cmTogglePanel(fxTab,fx,x);if(x)cmTogglePanel(appTab,app,false)};
  const setApp=x=>{cmTogglePanel(appTab,app,x);if(x)cmTogglePanel(fxTab,fx,false)};
  fxTab.addEventListener('click',()=>setFx(!fx.classList.contains('cm-open')));
  appTab.addEventListener('click',()=>setApp(!app.classList.contains('cm-open')));
  document.querySelector('[data-fx-close]')?.addEventListener('click',()=>setFx(false));
  document.querySelector('[data-app-close]')?.addEventListener('click',()=>setApp(false));
  // Desktop hover to reveal, but never require hover on touch devices.
  const fxWidget=document.querySelector('.cm-fx-widget');
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    let offTimer;
    fxWidget.addEventListener('mouseenter',()=>{clearTimeout(offTimer);setFx(true)});
    fxWidget.addEventListener('mouseleave',()=>{offTimer=setTimeout(()=>setFx(false),260)});
  }
  document.addEventListener('pointerdown',e=>{
    if(!fxWidget.contains(e.target))setFx(false);
    if(!document.querySelector('.cm-app-widget').contains(e.target))setApp(false);
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){setFx(false);setApp(false)}});
  cmLoadRates();cmLoadAppLinks();
}
async function cmLoadRates(){
  const tbody=document.querySelector('#fxRatesBody');if(!tbody)return;
  try{
    const response=await fetch('data/currency-rates.json',{cache:'no-store'});
    if(!response.ok)throw Error('Rates feed unavailable');
    const data=await response.json();
    const byCurrency=new Map((data.rates||[]).map(r=>[r.currency,r]));
    const fmt=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>0?Number(value).toFixed(4):'—';
    tbody.innerHTML=['USD','EUR','GBP'].map(code=>{
      const r=byCurrency.get(code)||{};
      const date=r.source_date||((r.buy!==null&&r.buy!==undefined)?data.source_date:null);
      const extra=date&&date!==data.source_date?` <small>(${safe(date)})</small>`:'';
      return `<tr><th scope="row">${safe(code)}${extra}</th><td>${fmt(r.buy)}</td><td>${fmt(r.sell)}</td></tr>`;
    }).join('');
    const dateEl=document.querySelector('#fxRatesDate');
    const sourceDate=data.source_date;
    const checked=data.checked_at?` · Last checked ${safe(data.checked_at.slice(0,10))}`:'';
    const sourceDateMs=sourceDate?Date.parse(sourceDate+'T00:00:00+06:00'):NaN;
    const daysOld=Number.isFinite(sourceDateMs)?Math.floor((Date.now()-sourceDateMs)/86400000):null;
    const incomplete=['USD','EUR','GBP'].some(code=>{const r=byCurrency.get(code);return !r||fmt(r.buy)==='—'||fmt(r.sell)==='—'});
    const label=incomplete?'Partial data · Unverified currencies shown as — · ':daysOld!==null&&daysOld>3?'Older published rates · ':'';
    dateEl.textContent=label+(sourceDate?`Published ${sourceDate}`:'Publication date unavailable')+checked;
  }catch{
    tbody.innerHTML='<tr><td colspan="3">Rates temporarily unavailable. Please check Bangladesh Bank.</td></tr>';
    document.querySelector('#fxRatesDate').textContent='No verified feed available';
  }
}

function cmStoreLink(url){
  if(typeof url!=='string'||!url.trim())return null;
  try{const parsed=new URL(url);return parsed.protocol==='https:'?parsed.href:null}catch{return null}
}
async function cmLoadAppLinks(){
  const container=document.querySelector('#appStoreLinks');if(!container)return;
  try{
    const response=await fetch('data/site-config.json',{cache:'no-store'});
    if(!response.ok)throw Error('Missing config');
    const config=await response.json();
    const links=[['App Store',cmStoreLink(config.app_store_url),''],['Google Play',cmStoreLink(config.google_play_url),'▶']];
    container.innerHTML=links.map(([name,url,icon])=>url
      ?`<a class="cm-store-btn" href="${safe(url)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">${icon}</span>${name}<span aria-hidden="true">↗</span></a>`
      :`<div class="cm-store-btn cm-disabled" aria-disabled="true"><span aria-hidden="true">${icon}</span>${name}<small>Link not configured</small></div>`).join('');
  }catch{container.textContent='App links are not yet configured.'}
}
cmFloatingControls();
