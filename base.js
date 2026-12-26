// A base: guarda tudo no celular e, se ligada, troca com o Firebase em tempo real.
// Oferece à tela db.doc/db.collection e um id por pessoa.
(() => {
const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(k)) ?? p } catch { return p } }, por = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { window.aviso?.('O celular está sem espaço para guardar.') } };
const sorte = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const cfg = Object.assign({ url: '', cod: '', uid: '', disc: false, de: '', chave: '' }, ler('rl-cfg', {}));
if (!cfg.uid) { cfg.uid = 'p' + sorte(8); por('rl-cfg', cfg) }
let rem = ler('rl-base', {}), fila = ler('rl-fila', []), priv = ler('rl-priv', {}), vista = {}, fonte = null, estado = cfg.url ? 'ligando' : 'local', veio = 0;
const ouv = [], C = window.Celular, copia = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const partes = p => p.split('/').filter(Boolean).map(decodeURIComponent);
// O Firebase não guarda vazio: aqui também não, para os dois lados ficarem iguais
const limpo = x => { if (x === null || x === undefined) return null; if (typeof x !== 'object') return x; const o = Array.isArray(x) ? [] : {}; let n = 0; for (const k in x) { const v = limpo(x[k]); if (v !== null) { o[k] = v; n++ } } return n ? o : null };
const poe = (a, p, v) => { v = limpo(v); if (!p.length) return v && typeof v === 'object' ? v : {}; const vai = (o, i) => { o = o && typeof o === 'object' ? (Array.isArray(o) ? { ...o } : { ...o }) : {}; if (i === p.length - 1) { if (v === null) delete o[p[i]]; else o[p[i]] = v } else { const f = vai(o[p[i]], i + 1); if (Object.keys(f).length) o[p[i]] = f; else delete o[p[i]] } return o }; return vai(a, 0) };
const aplica = (a, q) => { if (q.m === 'PATCH') { for (const k in q.b) a = poe(a, [...partes(q.p), ...partes(k)], q.b[k]); return a } return poe(a, partes(q.p), q.m === 'DELETE' ? null : q.b) };
const refaz = () => { vista = fila.reduce(aplica, rem) };
refaz();
const snap = c => { const o = c.startsWith('data/users/') ? priv : vista[c] || {}; const docs = Object.keys(o).filter(k => o[k] && typeof o[k] === 'object').sort().map(id => ({ id, exists: true, data: () => copia(o[id]) })); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: fila.length > 0 } } };
// Do que só eu vejo, o celular recebe só a data, para lembrar sem mostrar o nome
const soMeus = () => { const o = {}; for (const k in priv) { const r = priv[k]; if (r?.dia && !r.feito) o[k] = limpo({ t: 'Compromisso só seu', dia: r.dia, fim: r.fim, hora: r.hora }) } return o };
let ts; const paraCelular = () => { clearTimeout(ts); ts = setTimeout(() => { if (C) C.sincronizar(JSON.stringify({ url: cfg.url, cod: cfg.cod, uid: cfg.uid, disc: cfg.disc, priv: soMeus() }), JSON.stringify({ ...vista, buscas: undefined, uso: undefined })) }, 400) };
const avisa = c => { for (const o of ouv) if (!c || o.c === c) o.f(snap(o.c)); paraCelular() };
const muda = e => { if (e !== estado) { estado = e; window.dispatchEvent(new Event('base')) } };
const raiz = () => cfg.url + '/casais/' + cfg.cod, end = p => raiz() + (p ? '/' + p.split('/').map(encodeURIComponent).join('/') : '') + '.json';
let indo = false, espera = 1000, tf, toques = [];
const cruza = (a, b) => { a = partes(a); b = partes(b); return a.slice(0, b.length).every((x, i) => x === b[i]) };
async function escoa() {
  if (indo || !cfg.url) return; indo = true; clearTimeout(tf);
  try { while (fila.length) { const q = fila[0], corta = new AbortController, tc = setTimeout(() => corta.abort(), 20000); toques = [];
    const r = await fetch(end(q.p) + '?print=silent', { method: q.m, signal: corta.signal, body: q.m === 'DELETE' ? undefined : JSON.stringify(q.b) }).finally(() => clearTimeout(tc)); if (!cfg.url) return;
    if (r.status >= 500 || r.status === 429) throw 0;
    if (!r.ok && r.status !== 400 && r.status !== 413) { muda('recusada'); window.aviso?.('A base recusou. Suas mudanças ficam guardadas até as regras voltarem.'); tf = setTimeout(escoa, 60000); return } // nada se perde
    if (!r.ok) window.aviso?.('A base não aceitou uma mudança.');
    else if (!toques.some(p => cruza(p, q.p))) rem = aplica(rem, q); // se o servidor já falou deste pedaço, vale o que ele disse
    fila.shift(); por('rl-fila', fila); por('rl-base', rem); espera = 1000 }
  refaz(); avisa(); if (fila.length === 0) window.dispatchEvent(new Event('base')) } catch { muda('sem rede'); tf = setTimeout(escoa, espera); espera = Math.min(espera * 2, 60000) } finally { indo = false } }
function escreve(q) { if (cfg.url) { fila.push(q); por('rl-fila', fila); refaz(); escoa() } else { rem = aplica(rem, q); por('rl-base', rem); refaz() } avisa(q.p.split('/')[0]) }
function liga() { fonte?.close(); if (!cfg.url) return; fonte = new EventSource(raiz() + '.json');
  const chega = t => e => { let d; try { d = JSON.parse(e.data) } catch { return } if (!d) return; veio = Date.now(); toques.push(d.path); rem = t === 'put' ? aplica(rem, { m: 'PUT', p: d.path, b: d.data }) : aplica(rem, { m: 'PATCH', p: d.path, b: d.data }); por('rl-base', rem); refaz(); muda('ligada'); avisa(); escoa() };
  fonte.addEventListener('put', chega('put')); fonte.addEventListener('patch', chega('patch'));
  fonte.addEventListener('cancel', () => { muda('recusada'); fonte.close() });
  fonte.onerror = () => { if (fonte.readyState === 2) { setTimeout(liga, 15000) } muda('sem rede') } }
addEventListener('online', () => { liga(); escoa() }); document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg.url && (fonte?.readyState === 2 || Date.now() - veio > 6e4)) liga() });
const doc = p => { const s = p.split('/'), id = s.pop(), c = s.join('/'); if (s.length % 2 === 0) throw new TypeError('caminho: ' + p);
  if (c.startsWith('data/users/')) { const g = () => { por('rl-priv', priv); avisa(c) }; return { id, async set(d) { priv = { ...priv, [id]: copia(d) }; g() }, async update(d) { if (!priv[id]) throw { code: 'invalid_argument' }; let o = priv; o = aplica(o, { m: 'PATCH', p: id, b: plano(d) }); priv = o; g() }, async delete() { priv = { ...priv }; delete priv[id]; g() } } }
  return { id, async set(d) { escreve({ m: 'PUT', p, b: limpo(d) ?? {} }) }, async update(d) { if (!vista[c]?.[id]) throw { code: 'invalid_argument' }; escreve({ m: 'PATCH', p, b: plano(d) }) }, async delete() { escreve({ m: 'DELETE', p }) } } };
// {v:{u1:true}} vira {"v/u1":true}: cada um mexe só no seu pedaço
const plano = (d, a = '') => { const o = {}; for (const k in d) { const v = d[k]; if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) Object.assign(o, plano(v, a + k + '/')); else o[a + k] = Array.isArray(v) && !v.length ? null : v } return o };
const db = { doc, collection: c => ({ doc: i => doc(c + '/' + (i || sorte(6))), onSnapshot: f => { const o = { c, f }; ouv.push(o); setTimeout(() => f(snap(c))); return () => ouv.splice(ouv.indexOf(o), 1) } }) };
// O que mudou de a para b, folha por folha
const difere = (a, b, p = '', o = {}) => { for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) { const x = a?.[k], y = b?.[k]; if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) difere(x, y, p + k + '/', o); else if (JSON.stringify(x) !== JSON.stringify(y)) o[p + k] = y ?? null } return o };
const valida = u => { u = String(u).trim().replace(/\/+$/, ''); return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/i.test(u) || (window.__teste && /^http:\/\/localhost:\d+$/.test(u)) ? u : null };
const espia = async (u, c) => { let r; try { r = await fetch(u + '/casais/' + c + '.json') } catch { throw new Error('Não achei a base. Confira o endereço e a internet.') } if (r.status === 401 || r.status === 403) throw new Error('A base respondeu, mas recusou. Falta publicar as regras.'); if (!r.ok) throw new Error('A base respondeu com erro ' + r.status + '.'); return await r.json() };
const guarda = () => { por('rl-cfg', cfg); paraCelular() };
window.Base = { cfg, guarda, valida, get estado() { return estado }, get pend() { return fila.length }, get arvore() { return vista },
  codigo: () => btoa(JSON.stringify([cfg.url, cfg.cod])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  abre(t) { const m = String(t).match(/[A-Za-z0-9_-]{60,}/); try { const [u, c] = JSON.parse(atob(m[0].replace(/-/g, '+').replace(/_/g, '/'))); if (valida(u) && /^[a-f0-9]{24,64}$/.test(c)) return { url: valida(u), cod: c } } catch { } return null },
  // Cria: manda para a base nova o que já existe aqui
  async cria(u, zero) { if (zero) rem = limpo({ gente: { [cfg.uid]: vista.gente?.[cfg.uid] } }) || {}; const url = valida(u); if (!url) throw new Error('O endereço precisa terminar em firebaseio.com ou firebasedatabase.app.'); const cod = sorte(16); await espia(url, cod); const r = await fetch(url + '/casais/' + cod + '.json?print=silent', { method: 'PUT', body: JSON.stringify(rem) }); if (!r.ok) throw new Error('A base não aceitou gravar. Confira as regras.'); Object.assign(cfg, { url, cod, eco: false }); guarda(); fila = []; por('rl-fila', fila); por('rl-base', rem); por('rl-antes', {}); refaz(); avisa(); liga() },
  // Entra: fica com o que está na base e leva junto o que foi feito neste celular
  async entra({ url, cod }) { const la = await espia(url, cod); if (!la) throw new Error('Este código não abre nenhum casal. Peça um novo.');
    return { gente: la.gente || {}, fecha(u) {
      const velho = cfg.uid, meu = u || (la.gente?.[velho] ? 'p' + sorte(8) : velho), antes = ler('rl-antes', {}), volta = antes.cod === cod, outra = !!antes.cod && !volta, b0 = volta ? antes.t || {} : outra ? antes.v || antes.t || {} : { roles: limpo(SEMENTES) };
      const loc = volta || meu === velho ? rem : JSON.parse(JSON.stringify(rem).split(velho).join(meu)), q = [];
      for (const c of ['roles', 'gente', 'convites', 'recados', 'cofre', 'buscas']) { const L = loc[c] || {}, A = b0[c] || {}, S = la[c] || {};
        if (c === 'gente') { if (!S[meu]) q.push({ m: 'PUT', p: 'gente/' + meu, b: L[meu]?.nome ? L[meu] : { nome: 'Par' } }); continue }
        for (const id in L) { if (!A[id]) { if (!S[id]) q.push({ m: 'PUT', p: c + '/' + id, b: L[id] }) } else if (S[id] && !outra) { const d = difere(A[id], L[id]); if (Object.keys(d).length) q.push({ m: 'PATCH', p: c + '/' + id, b: d }) } }
        if (volta) for (const id in A) if (!L[id] && S[id]) q.push({ m: 'DELETE', p: c + '/' + id }) }
      Object.assign(cfg, { url, cod, uid: meu, eco: !!u }); rem = la; fila = q; por('rl-base', rem); por('rl-fila', fila); por('rl-antes', {}); por('rl-nome', !la.gente?.[meu] && !loc.gente?.[meu]?.nome); guarda() } } },
  era: () => !!ler('rl-antes', {}).cod,
  dupla: c => c && c.cod === cfg.cod && !!cfg.url,
  troca(u) { cfg.uid = u || 'p' + sorte(8); cfg.eco = !!u; por('rl-nome', !vista.gente?.[cfg.uid]); guarda() },
  // Sai da dupla: tira o próprio nome de lá e o da outra pessoa daqui. O que foi salvo continua neste celular
  desliga(apaga) { fonte?.close(); clearTimeout(tf); const eu = vista.gente?.[cfg.uid]; if (!apaga && !cfg.eco) fetch(end('gente/' + cfg.uid) + '?print=silent', { method: 'DELETE', keepalive: true }).catch(() => { }); por('rl-fora', [...ler('rl-fora', []), cfg.cod].slice(-20)); por('rl-antes', apaga ? {} : { cod: cfg.cod, t: rem, v: vista }); rem = limpo({ ...vista, gente: eu ? { [cfg.uid]: eu } : null }) || {}; fila = []; cfg.url = cfg.cod = ''; por('rl-base', rem); por('rl-fila', fila); guarda(); refaz(); avisa(); muda('local') },
  // Apaga a dupla da base, para os dois
  async apaga() { const r = await fetch(raiz() + '.json?print=silent', { method: 'DELETE' }); if (!r.ok) throw new Error('A base não deixou apagar.'); this.desliga(true) },
  copia: () => ({ roles_app: 1, base: { ...vista, buscas: undefined, uso: undefined }, meus: priv }),
  // Volta só o que falta: nada do que existe hoje é trocado
  restaura(t) { let d; try { d = JSON.parse(t) } catch { } const b = d?.roles_app ? d.base : d?.roles ? d : null; if (!b || typeof b !== 'object') throw new Error('Este texto não é uma cópia inteira do Borali.'); let n = 0;
    for (const c of ['roles', 'convites', 'recados', 'cofre']) for (const id in b[c] || {}) if (b[c][id] && typeof b[c][id] === 'object' && !vista[c]?.[id]) { escreve({ m: 'PUT', p: c + '/' + id, b: b[c][id] }); n++ }
    for (const id in d.meus || {}) if (!priv[id] && d.meus[id]?.t) { priv = { ...priv, [id]: d.meus[id] }; n++ } por('rl-priv', priv); avisa(); return n },
  semear(s) { if (!Object.keys(rem.roles || {}).length && !cfg.url && !ler('rl-semeou', 0)) { rem = { ...rem, roles: limpo(s) }; por('rl-base', rem); refaz(); avisa() } por('rl-semeou', 1) } };
window.claude = { use: async n => n === 'db' ? db : n === 'user' ? { id: async () => cfg.uid, can: async () => true } : null };
liga(); escoa(); paraCelular();
})();
