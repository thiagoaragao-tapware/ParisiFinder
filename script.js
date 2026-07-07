let PRODUCTS = [];
let currentProduct = null;
let backToStockItems = JSON.parse(localStorage.getItem('parisiBackToStock') || '[]');

const $ = id => document.getElementById(id);
const norm = v => String(v ?? '').trim().toUpperCase().replace(/[\s.\-_/]+/g, '');
const text = v => (v === undefined || v === null || String(v).trim() === '') ? '—' : String(v).trim();
const hasLocation = p => text(p.location) !== '—';
const nowText = () => new Date().toLocaleString('en-AU', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });

async function init(){
  try{
    const response = await fetch('data.json', { cache:'no-store' });
    PRODUCTS = await response.json();
    $('loadStatus').textContent = `${PRODUCTS.length.toLocaleString('en-AU')} products loaded`;
  }catch(err){
    $('loadStatus').textContent = 'Error loading data.json. Open it through GitHub Pages or Live Server.';
  }
  renderBackToStock();
}

function findProduct(query){
  const q = norm(query);
  if(!q) return null;
  return PRODUCTS.find(p => norm(p.product) === q) || PRODUCTS.find(p => norm(p.product).includes(q));
}

function getMatches(query){
  const q = norm(query);
  if(q.length < 1) return [];
  return PRODUCTS
    .filter(p => norm(p.product).includes(q) || norm(p.description).includes(q))
    .sort((a,b) => Number(hasLocation(b)) - Number(hasLocation(a)) || norm(a.product).localeCompare(norm(b.product)))
    .slice(0, 8);
}

function suggestionMarkup(matches){
  return matches.map(p => {
    const loc = hasLocation(p) ? text(p.location) : 'No location';
    const cls = hasLocation(p) ? 'has-loc' : 'no-loc';
    return `<button class="suggestion" type="button" data-code="${escapeHtml(p.product)}"><span><strong>${escapeHtml(p.product)}</strong><small>${escapeHtml(p.description || 'No description')}</small></span><em class="${cls}">${escapeHtml(loc)}</em></button>`;
  }).join('');
}

function showSuggestions(query){
  const box = $('suggestions');
  const matches = getMatches(query);
  if(!matches.length){ box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = suggestionMarkup(matches);
  box.hidden = false;
  box.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => showProduct(btn.dataset.code)));
}

function showStockSuggestions(query){
  const box = $('stockSuggestions');
  const matches = getMatches(query);
  if(!matches.length){ box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = suggestionMarkup(matches);
  box.hidden = false;
  box.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => { $('stockCodeInput').value = btn.dataset.code; box.hidden = true; addToBackToStock(btn.dataset.code); }));
}

function showScreen(id){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
  window.scrollTo(0,0);
}
function goHome(){ showScreen('home'); setTimeout(() => $('searchInput').focus(), 60); }
function openBackToStock(){ renderBackToStock(); showScreen('backStock'); setTimeout(() => $('stockCodeInput').focus(), 60); }

function showProduct(query){
  const product = findProduct(query);
  if(!product){
    $('loadStatus').textContent = 'Product not found. Please check the code.';
    $('loadStatus').style.color = '#d87669';
    return;
  }
  currentProduct = product;
  showScreen('result');
  $('suggestions').hidden = true;
  $('searchInput').value = '';

  const available = Number(String(product.availableStock || product.stockLevel || '0').replace(/[^0-9.-]/g,''));
  const noStock = available <= 0 || /not|no|out/i.test(product.status || '');
  $('stockBadge').textContent = noStock ? 'No stock' : 'In stock';
  $('stockBadge').classList.toggle('no-stock', noStock);
  $('resultCode').textContent = text(product.product);
  $('resultCodeTable').textContent = text(product.product);
  $('resultDescription').textContent = text(product.description);
  $('availableStock').textContent = text(product.availableStock || product.stockLevel);
  $('resultLocation').textContent = text(product.location);
  $('resultShelf').textContent = inferShelf(product.location);
  $('updatedDate').textContent = nowText();
  renderWarehouseMap(product.location);
  $('resultSearchInput').value = '';
}

function parseLocation(location){
  const raw = text(location);
  if(raw === '—') return null;
  const clean = raw.replace(/\s+/g,'').toUpperCase();
  const match = clean.match(/^([A-Z])([0-9]+)(?:[.\-]?([0-9]+))?/);
  if(!match) return { raw, aisle:null, bay:null, level:null };
  return { raw, aisle:match[1], bay:match[2] || null, level:match[3] || null };
}

function renderWarehouseMap(location){
  const info = parseLocation(location);
  const label = $('mapLocationLabel');
  const hint = $('mapHint');
  const pin = $('mapPin');
  const pinText = $('mapPinText');
  document.querySelectorAll('.aisle-group').forEach(group => group.classList.remove('active'));

  if(!info || !info.aisle){
    label.textContent = 'No location';
    hint.textContent = 'No warehouse location available for this item yet.';
    pin.classList.remove('visible');
    return;
  }

  label.textContent = info.raw;
  hint.textContent = `Aisle ${info.aisle}${info.bay ? ` • Bay ${info.bay}` : ''}${info.level ? ` • Level ${info.level}` : ''}`;
  const active = document.querySelector(`.aisle-group[data-aisle="${info.aisle}"]`);
  if(active) active.classList.add('active');

  const pinPositions = {
    B:[118,206], C:[210,206], D:[334,206], E:[426,206], F:[550,206], G:[642,206], H:[706,206],
    A:[62,206], I:[724,206], J:[724,206]
  };
  const pos = pinPositions[info.aisle];
  if(pos){
    pin.setAttribute('transform', `translate(${pos[0]} ${pos[1]})`);
    pinText.textContent = info.raw;
    pin.classList.add('visible');
  }else{
    pin.classList.remove('visible');
  }
}

function inferShelf(location){
  const loc = text(location);
  if(loc === '—') return '—';
  const clean = loc.replace(/\s+/g,'').toUpperCase();
  const m = clean.match(/^([A-Z]\d+)/);
  return m ? `${m[1]}L` : loc;
}

function addToBackToStock(code){
  const product = findProduct(code);
  const message = $('stockMessage');
  if(!product){ message.textContent = 'Item not found. Please check the code.'; message.className = 'stock-message error'; return; }
  if(backToStockItems.some(item => norm(item.code) === norm(product.product))){ message.textContent = 'This item is already on the list.'; message.className = 'stock-message error'; return; }
  backToStockItems.push({ code:text(product.product), location:text(product.location) });
  saveBackToStock(); renderBackToStock();
  $('stockCodeInput').value = ''; $('stockSuggestions').hidden = true; $('stockSuggestions').innerHTML = '';
  message.textContent = 'Item added.'; message.className = 'stock-message ok';
}
function removeBackToStock(index){ backToStockItems.splice(index,1); saveBackToStock(); renderBackToStock(); }
function saveBackToStock(){ localStorage.setItem('parisiBackToStock', JSON.stringify(backToStockItems)); }
function renderBackToStock(){
  const body = $('stockTableBody');
  if(!backToStockItems.length){ body.innerHTML = '<tr class="empty-row"><td colspan="3">No items added yet.</td></tr>'; }
  else{
    body.innerHTML = backToStockItems.map((item,index)=>`<tr><td>${escapeHtml(item.code)}</td><td>${escapeHtml(item.location)}</td><td><button type="button" aria-label="Remove item" data-remove="${index}">×</button></td></tr>`).join('');
    body.querySelectorAll('[data-remove]').forEach(btn => btn.addEventListener('click', () => removeBackToStock(Number(btn.dataset.remove))));
  }
  $('copyStockList').textContent = `Send to Stock (${backToStockItems.length})`;
}
async function copyBackToStock(){
  const content = backToStockItems.map(i => `${i.code}\t${i.location}`).join('\n');
  if(!content) return;
  await navigator.clipboard.writeText(`Item Code\tLocation\n${content}`);
  $('stockMessage').textContent = 'Back to Stock list copied.'; $('stockMessage').className = 'stock-message ok';
}
function escapeHtml(value){ return String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }

$('searchForm').addEventListener('submit', e => { e.preventDefault(); showProduct($('searchInput').value); });
$('resultSearchForm').addEventListener('submit', e => { e.preventDefault(); showProduct($('resultSearchInput').value); });
$('searchInput').addEventListener('input', e => showSuggestions(e.target.value));
$('resultSearchInput').addEventListener('input', e => showSuggestions(e.target.value));
$('backButton').addEventListener('click', goHome);
$('openBackToStock').addEventListener('click', openBackToStock);
$('closeBackToStock').addEventListener('click', goHome);
$('stockAddForm').addEventListener('submit', e => { e.preventDefault(); addToBackToStock($('stockCodeInput').value); });
$('stockCodeInput').addEventListener('input', e => showStockSuggestions(e.target.value));
$('addAnotherItem').addEventListener('click', () => $('stockCodeInput').focus());
$('addCurrentToStock').addEventListener('click', () => { if(currentProduct){ addToBackToStock(currentProduct.product); openBackToStock(); } });
$('copyStockList').addEventListener('click', copyBackToStock);
init();
