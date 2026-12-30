'use strict';
/* ===== Stenen en regels ===== */
const KLEUR = ['rood','blauw','groen','zwart'], TEKEN = ['●','■','▲','◆'];
const isJ = id => id >= 104;
const kl = id => Math.floor(id / 26), nr = id => id % 13 + 1;
const waarde = id => isJ(id) ? 30 : nr(id);
const som = l => l.reduce((a, id) => a + waarde(id), 0);
function schud(seed){
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const p = Array.from({length:106}, (_, i) => i);
  for(let i = 105; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  return p;
}
/* Geeft {ids, punten} in de juiste volgorde als het een geldige groep of rij is, anders null */
function schik(ids){
  const n = ids.length; if(n < 3 || n > 13) return null;
  const g = ids.filter(id => !isJ(id)), j = ids.filter(isJ);
  if(!g.length) return null;
  const alsGroep = n <= 4 && g.every(id => nr(id) === nr(g[0])) && new Set(g.map(kl)).size === g.length;
  if(alsGroep) return {ids:[...g].sort((a,b) => kl(a) - kl(b)).concat(j), punten:nr(g[0]) * n};
  if(!g.every(id => kl(id) === kl(g[0]))) return null;
  const s = [...g].sort((a,b) => nr(a) - nr(b)); const over = [...j], uit = [];
  for(let i = 0; i < s.length; i++){
    if(i){ let gat = nr(s[i]) - nr(s[i-1]) - 1; if(gat < 0) return null; while(gat--){ if(!over.length) return null; uit.push(over.shift()); } }
    uit.push(s[i]);
  }
  let lo = nr(s[0]), hi = nr(s[s.length - 1]);
  while(over.length){
    const jo = over.shift(), links = ids.indexOf(jo) < Math.min(...g.map(x => ids.indexOf(x)));
    if((links && lo > 1) || hi >= 13){ if(lo <= 1) return null; uit.unshift(jo); lo--; }
    else { uit.push(jo); hi++; }
  }
  let p = 0; for(let v = lo; v <= hi; v++) p += v;
  return {ids:uit, punten:p};
}
/* Ongeldige rij die uit twee geldige rijen bestaat (bv. 3-4-5-5-6-7) vanzelf splitsen */
function normaal(ids){
  const g = schik(ids); if(g) return [g.ids];
  if(ids.length >= 6 && !ids.some(isJ) && ids.every(id => kl(id) === kl(ids[0]))){
    const s = [...ids].sort((a,b) => nr(a) - nr(b));
    for(let k = 3; k <= s.length - 3; k++){
      const L = [], R = [];
      for(const id of s){ if(L.length < k && (!L.length || nr(id) === nr(L[L.length-1]) + 1)) L.push(id); else R.push(id); }
      if(schik(L) && schik(R)) return [L, R];
    }
  }
  return [ids];
}

/* Losse stenen of stukjes die samen een geldige reeks vormen, vanzelf aan elkaar leggen */
function voegSamen(tafel){
  let t = tafel.map(s => [...s]);
  for(;;){
    const los = t.map((s, i) => i).filter(i => !schik(t[i])); let beste = null;
    for(let a = 0; a < los.length; a++) for(let b = a + 1; b < los.length; b++){ const g = schik(los.slice(a, b + 1).flatMap(i => t[i])); if(g && (!beste || g.ids.length > beste.g.ids.length)) beste = {i:los.slice(a, b + 1), g}; }
    if(!beste) return t;
    t = t.flatMap((s, i) => i === beste.i[0] ? [beste.g.ids] : beste.i.includes(i) ? [] : [s]);
  }
}

/* ===== Spelstand ===== */
let G = null, T = null, kies = new Set(), sleep = null, klokId = null, klokEinde = 0;
const $ = id => document.getElementById(id);
const BEWAAR = 'cijfertafel1';
function bewaar(){ try{ localStorage.setItem(BEWAAR, JSON.stringify({G, T})); }catch(e){} }
function laad(){ try{ const o = JSON.parse(localStorage.getItem(BEWAAR)); if(o && o.G){ G = o.G; T = o.T; } }catch(e){} }
const willekeurig = () => crypto.getRandomValues(new Uint32Array(1))[0];

function nieuwSpel(o){
  const seed = willekeurig(), p = schud(seed);
  G = {id:willekeurig(), seed, ptr:28, zet:0, beurt:o.begin, begin:o.begin, namen:o.namen, score:o.score, hand:[p.slice(0,14), p.slice(14,28)],
    tafel:[], open:[0,0], pas:0, mode:o.mode, ik:o.ik || 0, tijd:o.tijd || 0, uit:null, sorteer:G && G.sorteer || 'kleur'};
  T = null; kies.clear();
}
const pot = () => 106 - G.ptr;
const wie = () => G.mode === 'twee' ? G.ik : G.beurt;
const aanZet = () => !G.uit && (G.mode === 'een' || G.beurt === G.ik);
function sorteer(l){
  const k = G.sorteer === 'cijfer' ? (id => isJ(id) ? 9999 + id : nr(id) * 10 + kl(id)) : (id => isJ(id) ? 9999 + id : kl(id) * 100 + nr(id));
  return [...l].sort((a,b) => k(a) - k(b));
}
function startBeurt(){ T = {hand:sorteer(G.hand[G.beurt]), tafel:G.tafel.map(s => [...s]), terug:[], genomen:null}; kies.clear(); melding(''); zetKlok(); bewaar(); }
const gelegd = () => G.hand[G.beurt].filter(id => !T.hand.includes(id));

/* Controle bij het beëindigen van de beurt. Geeft foutmelding of null */
function controle(){
  const n = gelegd();
  if(!n.length) return 'Je hebt nog geen steen gelegd.';
  if(T.tafel.some(s => !schik(s))) return 'Wat een stippellijn heeft, is nog geen geldige reeks. Leg minstens drie stenen tegen elkaar.';
  if(!G.open[G.beurt]){
    const oud = G.tafel.map(s => [...s].sort().join()), nieuw = T.tafel.map(s => [...s].sort().join());
    if(oud.some(s => !nieuw.includes(s))) return 'Voor je eerste keer mag je enkel eigen stenen gebruiken. Laat de tafel zoals ze was.';
    const p = T.tafel.filter(s => !oud.includes([...s].sort().join())).reduce((a, s) => a + schik(s).punten, 0);
    if(p < 30) return 'Je eerste keer moet minstens 30 punten waard zijn. Je hebt er nu ' + p + '.';
  }
  return null;
}
function verplaats(ids, doel){
  if(!T || T.genomen !== null || !ids.length) return;
  const eigen = G.hand[G.beurt];
  if(doel.soort === 'hand' && ids.some(id => !eigen.includes(id))){ melding('Een steen van de tafel mag niet op je plank.'); return; }
  const voor = JSON.stringify([T.hand, T.tafel]);
  const uitHand = ids.every(id => T.hand.includes(id));
  T.hand = T.hand.filter(id => !ids.includes(id));
  const geraakt = new Set();
  T.tafel = T.tafel.map((s, i) => { const r = s.filter(id => !ids.includes(id)); if(r.length !== s.length) geraakt.add(i); return r; });
  if(doel.soort === 'hand'){ const pos = doel.pos == null ? T.hand.length : Math.min(doel.pos, T.hand.length); T.hand.splice(pos, 0, ...ids); }
  else if(doel.soort === 'set'){ const s = T.tafel[doel.i]; s.splice(Math.min(doel.pos == null ? s.length : doel.pos, s.length), 0, ...ids); geraakt.add(doel.i); }
  else { T.tafel.push([...ids]); geraakt.add(T.tafel.length - 1); }
  T.tafel = T.tafel.flatMap((s, i) => !s.length ? [] : geraakt.has(i) ? normaal(s) : [s]);
  if(doel.soort !== 'hand') T.tafel = voegSamen(T.tafel);
  if(!(doel.soort === 'hand' && uitHand) && JSON.stringify([T.hand, T.tafel]) !== voor) T.terug.push(voor);
  kies.clear(); melding(''); bewaar(); teken();
}
function neem(){
  if(pot() > 0){ const id = schud(G.seed)[G.ptr++]; G.hand[G.beurt].push(id); T.hand = sorteer([...G.hand[G.beurt]]); T.tafel = G.tafel.map(s => [...s]); T.genomen = id; T.terug = []; G.pas = 0;
    melding('Je nam ' + (isJ(id) ? 'een joker' : KLEUR[kl(id)] + ' ' + nr(id)) + '. Geef de beurt door.'); }
  else { G.pas++; if(G.pas >= 2){ einde(null); return; } volgende(); return; }
  stopKlok(); bewaar(); teken();
}
function klaar(){
  if(T.genomen !== null){ volgende(); return; }
  if(!gelegd().length && !T.terug.length){ neem(); return; }
  if(!gelegd().length){ melding('Je hebt de tafel verschoven maar niets gelegd. Tik op “Beurt opnieuw” en neem dan een steen.'); return; }
  T.tafel = voegSamen(T.tafel); const f = controle(); if(f){ melding(f); bewaar(); teken(); melding(f); return; }
  G.hand[G.beurt] = [...T.hand]; G.tafel = T.tafel.map(s => [...s]); G.open[G.beurt] = 1; G.pas = 0;
  if(!T.hand.length){ einde(G.beurt); return; }
  volgende();
}
function volgende(){ stopKlok(); G.zet++; G.beurt ^= 1; T = null; kies.clear(); bewaar(); G.mode === 'een' ? toonDoorgeven() : toonCode(); }
function einde(w){
  stopKlok(); const a = som(G.hand[0]), b = som(G.hand[1]);
  if(w === null) w = a === b ? -1 : a < b ? 0 : 1;
  const p = Math.abs(a - b);
  if(w >= 0){ G.score[w] += p; G.score[w ^ 1] -= p; }
  G.uit = {w, p}; G.zet++; G.beurt ^= 1; T = null; bewaar(); G.mode === 'twee' ? toonCode() : toonEinde();
}

/* ===== Klok ===== */
function stopKlok(){ clearInterval(klokId); klokId = null; $('klok').textContent = ''; }
function zetKlok(){
  stopKlok(); if(!G.tijd) return; klokEinde = Date.now() + G.tijd * 1000;
  const tik = () => { const s = Math.max(0, Math.ceil((klokEinde - Date.now()) / 1000)); $('klok').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); $('klok').className = s <= 10 ? 'kort' : '';
    if(s <= 0){ stopKlok(); if(sleep){ sleep.geest && sleep.geest.remove(); sleep = null; } if(!T || T.genomen !== null) return;
      T.tafel = voegSamen(T.tafel); if(gelegd().length && !controle()){ klaar(); return; }
      neem(); if(T) melding('De tijd is om. ' + $('melding').textContent); } };
  klokId = setInterval(tik, 250); tik();
}

/* ===== Tekenen ===== */
const melding = t => { $('melding').textContent = t; };
function steen(id, extra){
  const d = document.createElement('div'); d.className = 'steen ' + (isJ(id) ? 'kj' : 'k' + kl(id)) + (kies.has(id) ? ' kies' : '') + (extra ? ' ' + extra : ''); d.dataset.id = id;
  const n = document.createElement('span'), i = document.createElement('i'); n.textContent = isJ(id) ? '★' : nr(id); i.textContent = isJ(id) ? 'joker' : TEKEN[kl(id)]; if(isJ(id)) i.style.fontSize = 'calc(var(--t)*.24)';
  d.append(n, i); d.setAttribute('aria-label', isJ(id) ? 'joker' : KLEUR[kl(id)] + ' ' + nr(id)); return d;
}
function pas(el, max, min){ for(let t = max; t >= min; t -= 2){ el.style.setProperty('--t', t + 'px'); if(el.scrollHeight <= el.clientHeight + 1) return; } }
function teken(){
  if(!G) return;
  const mijn = aanZet() && T, w = wie(), hand = mijn ? T.hand : sorteer(G.hand[w]), tafel = mijn ? T.tafel : G.tafel, eigen = mijn ? new Set(gelegd()) : new Set();
  [0,1].forEach(i => { const e = $('s' + i); e.textContent = G.namen[i] + ': ' + (i === w ? hand.length : G.hand[i].length) + ' stenen'; e.className = 'speler' + (G.beurt === i && !G.uit ? ' beurt' : ''); });
  $('pot').textContent = 'Pot: ' + pot();
  const tf = $('tafel'); tf.textContent = '';
  if(!tafel.length){ const l = document.createElement('div'); l.id = 'leeg'; l.textContent = mijn ? 'Sleep stenen hierheen, of tik ze aan en tik dan op de tafel.' : 'De tafel is nog leeg.'; tf.append(l); }
  tafel.forEach((s, i) => { const d = document.createElement('div'); d.className = 'set' + (schik(s) ? '' : ' fout'); d.dataset.i = i; s.forEach(id => d.append(steen(id, eigen.has(id) ? 'nieuw' : ''))); tf.append(d); });
  const pl = $('plank'); pl.textContent = ''; hand.forEach(id => pl.append(steen(id, mijn && T.genomen === id ? 'vers' : '')));
  pas(pl, innerWidth < 600 ? 44 : 60, 34); pas(tf, innerWidth < 600 ? 40 : 54, 26);
  const bezig = mijn && T.genomen === null;
  $('undo').disabled = !bezig || !T.terug.length; $('reset').disabled = !bezig || !T.terug.length;
  $('codeTonen').hidden = !(G.mode === 'twee' && !mijn);
  const k = $('klaar');
  k.textContent = !mijn ? 'Scan code van ' + G.namen[G.ik ^ 1] : !bezig ? 'Beurt doorgeven' : (gelegd().length || T.terug.length) ? 'Klaar' : pot() ? 'Neem een steen' : 'Passen';
  if(!mijn && !$('melding').textContent) melding(G.namen[G.beurt] + ' is aan de beurt.');
}

/* ===== Slepen en tikken ===== */
function onder(x, y, slepen){
  const e = document.elementFromPoint(x, y); if(!e) return null;
  const set = e.closest('.set');
  const index = (houder, assen) => { const l = [...houder.querySelectorAll('.steen')].filter(z => !z.classList.contains('weg')); let p = 0; for(const z of l){ const r = z.getBoundingClientRect(); if(assen ? (y > r.bottom || (y >= r.top && x > r.left + r.width / 2)) : x > r.left + r.width / 2) p++; } return p; };
  if(set) return {soort:'set', i:+set.dataset.i, pos:index(set), el:set};
  if(e.closest('#plank')) return {soort:'hand', pos:index($('plank'), true), el:$('plank')};
  if(e.closest('#tafel')){
    if(slepen){ let best = null; const z = parseFloat(getComputedStyle($('tafel')).getPropertyValue('--t'));
      for(const s of document.querySelectorAll('#tafel .set')){ if(!s.querySelector('.steen:not(.weg)')) continue; const r = s.getBoundingClientRect(), a = Math.max(r.left - x, x - r.right, 0), b = Math.max(r.top - y, y - r.bottom, 0); if(a <= z && b <= z * .4 && (!best || a + b < best.a)) best = {a:a + b, s}; }
      if(best) return {soort:'set', i:+best.s.dataset.i, pos:index(best.s), el:best.s}; }
    return {soort:'nieuw', el:$('tafel')}; }
  return null;
}
const wisDoel = () => document.querySelectorAll('.doel').forEach(e => e.classList.remove('doel'));
function begin(e){
  if(!T || !aanZet() || T.genomen !== null || sleep || !e.isPrimary) return;
  const s = e.target.closest('.steen'); if(!s && !e.target.closest('#tafel,#plank')) return;
  sleep = {pid:e.pointerId, x:e.clientX, y:e.clientY, id:s ? +s.dataset.id : null, geest:null};
}
function beweeg(e){
  if(!sleep || e.pointerId !== sleep.pid || sleep.id === null) return;
  if(!sleep.geest){
    if(Math.hypot(e.clientX - sleep.x, e.clientY - sleep.y) < 8) return;
    sleep.ids = kies.has(sleep.id) ? [...document.querySelectorAll('.steen.kies')].map(z => +z.dataset.id) : [sleep.id];
    const g = document.createElement('div'); g.id = 'geest'; sleep.ids.forEach(id => { const z = steen(id); z.classList.remove('kies'); g.append(z); }); document.body.append(g); sleep.geest = g;
    document.querySelectorAll('#tafel .steen,#plank .steen').forEach(z => { if(sleep.ids.includes(+z.dataset.id)) z.classList.add('weg'); });
  }
  e.preventDefault(); sleep.geest.style.transform = 'translate(' + (e.clientX - 28) + 'px,' + (e.clientY - 60) + 'px)';
  wisDoel(); const d = onder(e.clientX, e.clientY, true); if(d) d.el.classList.add('doel');
}
function los(e){
  if(!sleep || e.pointerId !== sleep.pid) return; const s = sleep; sleep = null; wisDoel();
  if(s.geest){ const d = e.type === 'pointercancel' ? null : onder(e.clientX, e.clientY, true); s.geest.remove(); if(d) verplaats(s.ids, d); teken(); return; }
  if(e.type === 'pointercancel' || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) return;
  const d = onder(e.clientX, e.clientY); if(!d) return;
  const gekozen = [...document.querySelectorAll('.steen.kies')].map(z => +z.dataset.id);
  if(gekozen.length && d.soort === 'set' && !T.tafel[d.i].some(id => kies.has(id))){ verplaats(gekozen, d); return; }
  if(s.id !== null){ kies.has(s.id) ? kies.delete(s.id) : kies.add(s.id); teken(); return; }
  if(gekozen.length && d.soort !== 'set') verplaats(gekozen, d.soort === 'hand' ? {soort:'hand'} : d);
}
document.addEventListener('pointerdown', begin); document.addEventListener('pointermove', beweeg, {passive:false}); document.addEventListener('pointerup', los); document.addEventListener('pointercancel', los);
document.addEventListener('touchmove', e => { if(sleep && sleep.id !== null) e.preventDefault(); }, {passive:false});

/* ===== Code voor de andere tablet: volledige spelstand in bytes ===== */
const crc = b => { let c = 0xFFFF; for(const x of b){ c ^= x << 8; for(let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; };
function inpakken(){
  const b = [0xC7, 1], u32 = v => b.push(v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255), tx = s => { const e = new TextEncoder().encode(s).slice(0, 40); b.push(e.length, ...e); }, l = a => b.push(a.length, ...a);
  u32(G.id); u32(G.seed); b.push(G.ptr, G.zet >> 8, G.zet & 255, G.beurt | G.begin << 1 | G.open[0] << 2 | G.open[1] << 3 | G.ik << 4, G.pas, G.tijd / 60);
  G.score.forEach(s => u32(s + 100000)); G.namen.forEach(tx);
  b.push(G.uit ? G.uit.w + 2 : 0); if(G.uit) b.push(G.uit.p >> 8, G.uit.p & 255);
  G.hand.forEach(l); b.push(G.tafel.length); G.tafel.forEach(l);
  const c = crc(b); b.push(c >> 8, c & 255); return b;
}
function uitpakken(b){
  b = [...b]; if(b.length < 40 || b[0] !== 0xC7 || b[1] !== 1) return null;
  const c = crc(b.slice(0, -2)); if(b[b.length - 2] !== c >> 8 || b[b.length - 1] !== (c & 255)) return null;
  let p = 2; const u8 = () => b[p++], u32 = () => (u8() * 16777216 + (u8() << 16) + (u8() << 8) + u8()), l = () => { const n = u8(), r = b.slice(p, p + n); p += n; return r; };
  const g = {id:u32(), seed:u32(), ptr:u8(), zet:u8() * 256 + u8()}, f = u8();
  Object.assign(g, {beurt:f & 1, begin:f >> 1 & 1, open:[f >> 2 & 1, f >> 3 & 1], ik:f >> 4 & 1 ^ 1, pas:u8(), tijd:u8() * 60, score:[u32() - 100000, u32() - 100000]});
  g.namen = [l(), l()].map(x => new TextDecoder().decode(new Uint8Array(x)));
  const w = u8(); g.uit = w ? {w:w - 2, p:u8() * 256 + u8()} : null;
  g.hand = [l(), l()]; g.tafel = Array.from({length:u8()}, l); g.mode = 'twee'; g.sorteer = G && G.sorteer || 'kleur';
  const alle = [...g.hand[0], ...g.hand[1], ...g.tafel.flat()];
  return alle.length === g.ptr && new Set(alle).size === g.ptr && alle.every(x => x < 106) ? g : null;
}
qrcode.stringToBytes = s => [...s].map(c => c.charCodeAt(0) & 255);
function tekenQR(cv){
  const q = qrcode(0, 'M'); q.addData(String.fromCharCode(...inpakken()), 'Byte'); q.make();
  const n = q.getModuleCount(), m = Math.max(4, Math.floor(900 / (n + 8))); cv.width = cv.height = (n + 8) * m;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000';
  for(let y = 0; y < n; y++) for(let x = 0; x < n; x++) if(q.isDark(y, x)) c.fillRect((x + 4) * m, (y + 4) * m, m, m);
}
function ontvang(bytes){
  const g = uitpakken(bytes); if(!g) return false;
  if(G && G.mode === 'twee' && G.id === g.id){
    if(g.zet <= G.zet){ scanTip('Deze code heb je al gehad. Laat de code van de laatste beurt scannen.'); return false; }
  } else if(G && !G.uit && G.zet > 0 && !confirm('Dit is een ander spel. Je huidige spel stoppen en dit spel openen?')){ stopCamera(); toonStart(); return true; }
  G = g; T = null; kies.clear(); stopCamera(); bewaar(); G.uit ? toonEinde() : toonSpel(); return true;
}

/* ===== Camera ===== */
let stroom = null, scanAan = false, kant = 'environment';
function stopCamera(){ scanAan = false; if(stroom) stroom.getTracks().forEach(t => t.stop()); stroom = null; }
function scanTip(t){ const e = $('scantip'); if(e) e.textContent = t; }
/* Per beeldje een andere uitsnede en grootte: verkleinen haalt ruis weg, inzoomen helpt bij grote codes */
const POGING = [[1,480],[1,720],[.75,480],[1,360],[.75,640]];
const cvs = document.createElement('canvas'), ctx = cvs.getContext('2d', {willReadFrequently:true});
function lees(bron, w, h, i){
  const [uit, z] = POGING[i % POGING.length], m = Math.min(w, h) * uit; cvs.width = cvs.height = z; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bron, (w - m) / 2, (h - m) / 2, m, m, 0, 0, z, z);
  const r = jsQR(ctx.getImageData(0, 0, z, z).data, z, z, {inversionAttempts:'dontInvert'});
  return r && r.binaryData.length ? r.binaryData : null;
}
async function toonScan(){
  stopKlok(); scherm('<h1>Scan de code</h1><p id="scantip">Richt de camera op het scherm van de andere tablet.</p><video id="vid" playsinline muted></video><div class="rij"><button id="draai">Andere camera</button><button id="stop">Terug</button></div>');
  $('stop').onclick = () => { stopCamera(); G ? (G.uit ? toonEinde() : toonSpel()) : toonStart(); };
  $('draai').onclick = () => { kant = kant === 'environment' ? 'user' : 'environment'; stopCamera(); toonScan(); };
  const v = $('vid');
  try{ const s = await navigator.mediaDevices.getUserMedia({audio:false, video:{facingMode:kant, width:{ideal:1280}, height:{ideal:720}}}); if(!document.body.contains(v)){ s.getTracks().forEach(t => t.stop()); return; } stroom = s; v.srcObject = s; await v.play(); }
  catch(e){ scanTip('De camera start niet. Geef toestemming voor de camera, of speel samen op één tablet.'); return; }
  scanAan = true; let i = 0;
  const lus = () => { if(!scanAan || !document.body.contains(v)) return;
    if(v.videoWidth){ const d = lees(v, v.videoWidth, v.videoHeight, i++); if(d && ontvang(d)) return; }
    setTimeout(lus, 60); };
  lus();
}

/* ===== Schermen ===== */
const veilig = s => String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
function scherm(html){ $('scherm').className = 'scherm'; $('in').innerHTML = html; $('scherm').hidden = false; $('spel').hidden = true; $('scherm').scrollTop = 0; }
function toonSpel(){ $('scherm').hidden = true; $('spel').hidden = false; melding(''); if(aanZet()){ if(!T) startBeurt(); else if(T.genomen === null) zetKlok(); } teken(); if(T && T.genomen !== null) melding('Je hebt een steen genomen. Geef de beurt door.'); }
function toonDoorgeven(){ stopKlok(); scherm('<h1>Beurt aan ' + veilig(G.namen[G.beurt]) + '</h1><p>Geef de tablet door. ' + veilig(G.namen[G.beurt ^ 1]) + ' kijkt even weg.</p><button class="hoofd" id="ga">Ik ben ' + veilig(G.namen[G.beurt]) + ', toon mijn stenen</button><button id="m">Menu</button>'); $('ga').onclick = toonSpel; $('m').onclick = toonStart; }
function toonCode(){
  stopKlok(); const a = veilig(G.namen[G.ik ^ 1]);
  scherm('<h1>Laat ' + a + ' dit scannen</h1><canvas id="qr" aria-label="Code met de spelstand"></canvas><button class="hoofd" id="ga">' + a + ' heeft gescand</button>');
  $('scherm').className = 'scherm wit'; tekenQR($('qr')); $('ga').onclick = () => G.uit ? toonEinde() : toonSpel();
}
const stand = () => '<p>' + veilig(G.namen[0]) + ' ' + G.score[0] + ' punten, ' + veilig(G.namen[1]) + ' ' + G.score[1] + ' punten</p>';
function toonEinde(){
  const u = G.uit; scherm('<h1>' + (u.w < 0 ? 'Gelijkspel' : veilig(G.namen[u.w]) + ' wint!') + '</h1><p>' + (u.w < 0 ? 'Jullie hebben evenveel punten over.' : 'Goed voor ' + u.p + ' punten.') + '</p><p class="klein">Totaal</p>' + stand() +
    '<div class="rij"><button class="hoofd" id="n">Nieuw spel</button>' + (G.mode === 'twee' ? '<button id="sc">Scan nieuw spel</button><button id="co">Toon code</button>' : '') + '<button id="m">Menu</button></div>' + (G.mode === 'twee' ? '<p class="klein">Eén van jullie start het nieuwe spel, de andere scant.</p>' : ''));
  $('n').onclick = () => { nieuwSpel({namen:G.namen, score:G.score, begin:G.begin ^ 1, mode:G.mode, ik:G.ik, tijd:G.tijd}); bewaar(); G.mode === 'een' ? toonDoorgeven() : aanZet() ? toonSpel() : toonCode(); };
  if($('sc')){ $('sc').onclick = toonScan; $('co').onclick = toonCode; } $('m').onclick = toonStart;
}
let klaarOffline = false;
function toonStart(){
  stopKlok(); stopCamera();
  scherm('<h1>Cijfertafel</h1>' + (G ? '<button class="hoofd" id="verder">' + (G.uit ? 'Bekijk de stand' : 'Speel verder') + '</button>' : '') +
    '<div class="rij"><button ' + (G ? '' : 'class="hoofd"') + ' id="een">Nieuw spel op één tablet</button><button id="twee">Nieuw spel op twee tablets</button></div><button id="mee">Meedoen: scan de andere tablet</button><button id="uitleg">Spelregels</button><p class="klein" id="off"></p>');
  if(G) $('verder').onclick = () => G.uit ? toonEinde() : G.mode === 'een' ? toonDoorgeven() : toonSpel();
  $('een').onclick = () => toonNieuw('een'); $('twee').onclick = () => toonNieuw('twee'); $('mee').onclick = toonScan; $('uitleg').onclick = toonRegels; offline();
}
function offline(){ const e = $('off'); if(e) e.textContent = klaarOffline ? 'Klaar om zonder internet te spelen.' : 'Nog niet klaar om zonder internet te spelen. Laat deze pagina even open met wifi.'; }
function toonNieuw(mode){
  let v = {}; try{ v = JSON.parse(localStorage.getItem(BEWAAR + 'namen')) || {}; }catch(e){}
  const n = G ? G.namen : v.namen || ['Danny','Martine'];
  scherm('<h1>Nieuw spel</h1>' + (mode === 'twee' ? '<p>Deze tablet is voor speler 1. Speler 2 kiest op de andere tablet “Meedoen”.</p>' : '') + '<div class="rij"><label>Speler 1<input id="n0" maxlength="14"></label><label>Speler 2<input id="n1" maxlength="14"></label></div><label>Tijd per beurt<select id="tijd"><option value="0">Geen limiet</option><option value="60">1 minuut</option><option value="120">2 minuten</option></select></label>' +
    (G && (G.score[0] || G.score[1]) ? '<label style="flex-direction:row;align-items:center"><input type="checkbox" id="nul" style="width:26px;height:26px"> Punten terug op nul</label>' : '') + '<div class="rij"><button class="hoofd" id="s">Start</button><button id="t">Terug</button></div>');
  $('n0').value = n[0]; $('n1').value = n[1]; $('tijd').value = String(G ? G.tijd : v.tijd || 0);
  $('t').onclick = toonStart;
  $('s').onclick = () => {
    if(G && !G.uit && G.zet > 0 && !confirm('Er loopt nog een spel. Toch een nieuw spel starten?')) return;
    const namen = [$('n0').value.trim() || 'Speler 1', $('n1').value.trim() || 'Speler 2'], tijd = +$('tijd').value;
    const zelfde = G && G.namen.join() === namen.join() && !($('nul') && $('nul').checked);
    try{ localStorage.setItem(BEWAAR + 'namen', JSON.stringify({namen, tijd})); }catch(e){}
    nieuwSpel({namen, tijd, mode, ik:0, score:zelfde ? [...G.score] : [0,0], begin:willekeurig() & 1}); bewaar();
    mode === 'een' ? toonDoorgeven() : aanZet() ? toonSpel() : toonCode();
  };
}
function toonRegels(){
  scherm('<h1>Spelregels</h1><ul class="regels"><li>Er zijn 106 stenen: 1 tot 13 in vier kleuren, alles dubbel, en twee jokers. Je begint met 14 stenen.</li><li><b>Rij:</b> minstens drie opeenvolgende cijfers in dezelfde kleur. <b>Groep:</b> drie of vier keer hetzelfde cijfer in verschillende kleuren.</li><li>De eerste keer leg je minstens 30 punten, enkel met eigen stenen. Een joker telt voor de steen die hij vervangt.</li><li>Daarna mag je alle reeksen op tafel verschuiven, zolang alles klopt op het einde van je beurt.</li><li>Een joker op tafel mag je verplaatsen, maar niet op je plank nemen.</li><li>Kan of wil je niet leggen, neem dan een steen. Je beurt is dan voorbij.</li><li>Wie eerst geen stenen meer heeft, wint de punten van de ander. Een joker op je plank kost 30.</li><li>Is de pot leeg en passen jullie allebei, dan wint wie de minste punten over heeft.</li></ul><p class="klein">Een steen verplaatsen: slepen, of een of meer stenen aantikken en dan tikken waar ze moeten liggen.</p><button class="hoofd" id="t">Terug</button>'); $('t').onclick = toonStart;
}

/* ===== Knoppen en start ===== */
$('opKleur').onclick = () => { G.sorteer = 'kleur'; if(T) T.hand = sorteer(T.hand); bewaar(); teken(); };
$('opCijfer').onclick = () => { G.sorteer = 'cijfer'; if(T) T.hand = sorteer(T.hand); bewaar(); teken(); };
$('undo').onclick = () => { if(T && T.terug.length){ [T.hand, T.tafel] = JSON.parse(T.terug.pop()); kies.clear(); melding(''); bewaar(); teken(); } };
$('reset').onclick = () => { if(T){ T.hand = sorteer(G.hand[G.beurt]); T.tafel = G.tafel.map(s => [...s]); T.terug = []; kies.clear(); melding(''); bewaar(); teken(); } };
$('klaar').onclick = () => aanZet() ? klaar() : toonScan();
$('codeTonen').onclick = toonCode; $('menu').onclick = toonStart;
addEventListener('resize', () => { if(!$('spel').hidden) teken(); });
laad(); toonStart();
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.ready.then(() => { klaarOffline = true; offline(); });
}
