import * as N from './native.js';
import { CATS, guessCat, parse } from '../../shared/parse.js';
import { lerBoleto, categoriaDoBoleto } from './boleto.js';
import { lerExtrato, conciliar } from './extrato.js';
import { ANEXOS, aliquota } from './simples.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = v => BRL.format(v || 0).replace(/ /g, ' ');
const short = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + (a >= 1e6 ? (a / 1e6).toFixed(1).replace('.', ',') + ' mi' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.', ',') + ' mil' : Math.round(a)); };
const pct = v => isFinite(v) ? (v * 100).toFixed(0) + '%' : '—';
const pct2 = v => isFinite(v) ? (v * 100).toFixed(2).replace('.', ',') + '%' : '—';
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
let TODAY = ymd(new Date());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const mk = s => String(s).slice(0, 7);
const addM = (k, n) => { let [y, m] = k.split('-').map(Number); m += n - 1; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12 + 1; return `${y}-${pad(m)}`; };
const addMD = (s, n) => { const d = pd(s), day = d.getDate(), t = new Date(d.getFullYear(), d.getMonth() + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(day, last)); return ymd(t); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const mLab = k => MES[+k.slice(5) - 1] + '/' + k.slice(2, 4);
const mNome = k => MESL[+k.slice(5) - 1].toLowerCase();
const dm = s => s.slice(8) + '/' + s.slice(5, 7);
const dmy = s => s ? dm(s) + '/' + s.slice(0, 4) : '';
const DOW = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const parseVal = s => { s = String(s).replace(/[^\d,.-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return Math.round(parseFloat(s) * 100) / 100 || 0; };
const sum = (arr, f = e => e.valor) => arr.reduce((a, e) => a + f(e), 0);
const FORMAS = ['Pix', 'Boleto', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Transferência', 'Débito automático'];
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>';
const CLIP = '<svg class="clip" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg>';
const CFG0 = { saldoPF: 0, saldoPJ: 0, lock: false, avisos: true, avisoHora: 9, avisoDias: 1, regime: 'nenhum', meiValor: 0, botUrl: '', tgToken: '', tgOk: false, lastBkp: '' };
const CONF = window.CAIXA_CONFIG || {};

const S = { tab: 'inicio', conta: 'ALL', mes: mk(TODAY), st: 'todos', q: '', base: 'prev', items: [], cfg: { ...CFG0 }, ready: false, edit: null, ft: 'P', fc: 'PF', delArm: false, wipeArm: false, anexo: undefined, anexoPrev: null, imp: null, locked: false, pausedAt: 0, tgCode: '', bio: '' };
try { const u = JSON.parse(localStorage.getItem('fin-ui') || '{}'); S.tab = u.tab || S.tab; S.conta = u.conta || S.conta; } catch (e) {}

/* ---------- dados ---------- */
let tt, tAcao = null;
function toast(t, acao, fn, ms) {
  const el = $('#toast'); el.textContent = t; tAcao = null; el.classList.remove('act');
  if (acao) { const b = document.createElement('button'); b.type = 'button'; b.textContent = acao; b.dataset.act = 'toastAcao'; el.append(' ', b); tAcao = fn; el.classList.add('act'); }
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => { el.classList.remove('on', 'act'); tAcao = null; }, ms || 2800);
}
async function putMany(arr) {
  try {
    await N.db.put(arr);
    for (const e of arr) { const i = S.items.findIndex(x => x.id === e.id); i < 0 ? S.items.push(e) : S.items[i] = e; }
    render(); sched(); return true;
  } catch (e) { toast('Não foi possível salvar: ' + (e.message || e)); return false; }
}
async function delMany(ids) {
  try { await N.db.del(ids); S.items = S.items.filter(x => !ids.includes(x.id)); render(); sched(); }
  catch (e) { toast('Não foi possível excluir: ' + (e.message || e)); }
}
/* exclusão com "Desfazer": some da tela na hora e só sai do banco depois de alguns segundos */
let pend = null;
async function commitDel() {
  if (!pend) return; const p = pend; pend = null; clearTimeout(p.t);
  try { await N.db.del(p.ids); sched(); } catch (e) { S.items.push(...p.itens); render(); toast('Não foi possível excluir: ' + (e.message || e)); }
}
async function excluir(ids) {
  await commitDel();
  const itens = S.items.filter(x => ids.includes(x.id)); if (!itens.length) return;
  S.items = S.items.filter(x => !ids.includes(x.id)); render();
  pend = { ids, itens, t: setTimeout(commitDel, 6000) };
  toast(ids.length > 1 ? `${ids.length} lançamentos excluídos` : 'Lançamento excluído', 'Desfazer', () => {
    if (!pend) return; clearTimeout(pend.t); S.items.push(...pend.itens); pend = null; render(); toast('Lançamento restaurado');
  }, 6000);
}
async function saveCfg() { try { await N.db.setCfg(S.cfg); } catch (e) { toast('Não foi possível salvar os ajustes'); } render(); }
const botUrl = () => (S.cfg.botUrl || CONF.botUrl || '').replace(/\/+$/, '');

/* ---------- cálculos ---------- */
const inC = e => S.conta === 'ALL' || e.conta === S.conta;
const sg = e => e.tipo === 'R' ? 1 : -1;
const late = e => !e.pago && e.venc < TODAY;
const its = () => S.items.filter(inC);
const inMes = (e, k, b = 'prev') => b === 'prev' ? mk(e.venc) === k : (e.pago && mk(e.dataPag || e.venc) === k);
function agg(list, k, b = 'prev') { const r = { rec: 0, pag: 0, recOk: 0, pagOk: 0 }; for (const e of list) { if (!inMes(e, k, b)) continue; if (e.tipo === 'R') { r.rec += e.valor; if (e.pago) r.recOk += e.valor; } else { r.pag += e.valor; if (e.pago) r.pagOk += e.valor; } } return r; }
function saldoHoje(list, conta = S.conta) { let s = (conta !== 'PJ' ? +S.cfg.saldoPF || 0 : 0) + (conta !== 'PF' ? +S.cfg.saldoPJ || 0 : 0); for (const e of list) if (e.pago && (e.dataPag || e.venc) <= TODAY) s += sg(e) * e.valor; return s; }
function proj(list, days = 90) {
  let s = saldoHoje(list); const end = addD(TODAY, days), by = {};
  for (const e of list) { if (e.pago || e.venc > end) continue; const d = e.venc < TODAY ? TODAY : e.venc; by[d] = (by[d] || 0) + sg(e) * e.valor; }
  const pts = []; let min = { v: Infinity, d: TODAY };
  for (let i = 0; i <= days; i++) { const d = addD(TODAY, i); s += by[d] || 0; pts.push([i, s, d]); if (s < min.v) min = { v: s, d }; }
  return { pts, min, end: s };
}
function byCat(list, k, tipo, b = 'prev') { const m = {}; for (const e of list) if (e.tipo === tipo && inMes(e, k, b)) m[e.cat] = (m[e.cat] || 0) + e.valor; return Object.entries(m).sort((a, b) => b[1] - a[1]); }

/* ---------- DAS estimado ---------- */
function das(k = S.mes) {
  const pj = S.items.filter(e => e.conta === 'PJ' && e.tipo === 'R');
  const recMes = sum(pj.filter(e => mk(e.venc) === k));
  if (S.cfg.regime === 'mei') return { mei: true, valor: +S.cfg.meiValor || 0, recMes };
  if (!ANEXOS[S.cfg.regime]) return null;
  const meses = [...Array(12)].map((_, i) => addM(k, -i - 1));
  const porMes = meses.map(m => sum(pj.filter(e => mk(e.venc) === m)));
  const n = porMes.filter(v => v > 0).length;
  const tot = sum(porMes, v => v);
  const rbt12 = n === 0 ? recMes * 12 : n < 12 ? tot / n * 12 : tot;
  const a = aliquota(S.cfg.regime, rbt12);
  return a ? { ...a, rbt12, proporcional: n < 12, recMes, valor: Math.round(recMes * a.efetiva * 100) / 100 } : null;
}

/* ---------- leitura do analista ---------- */
function insights() {
  const out = [], k = S.mes, all = S.items, L = its();
  const pj = agg(all.filter(e => e.conta === 'PJ'), k), pf = agg(all.filter(e => e.conta === 'PF'), k);
  if (S.conta !== 'PF' && pj.rec > 0) {
    const m = (pj.rec - pj.pag) / pj.rec;
    out.push(m < 0 ? ['hot', `A empresa fecha ${mNome(k)} no prejuízo: ${money(pj.rec - pj.pag)} (margem ${pct(m)}). Reveja custos de fornecedores e preços.`] : m < .1 ? ['warn', `Margem líquida da empresa está apertada: ${pct(m)}. Acima de 10–15% dá folga para imprevistos.`] : ['ok', `Margem líquida da empresa no mês: ${pct(m)} (${money(pj.rec - pj.pag)} de resultado).`]);
  }
  if (S.conta !== 'PJ' && pf.rec > 0) {
    const c = pf.pag / pf.rec;
    out.push(c > 1 ? ['hot', `Gastos pessoais passam a renda do mês em ${money(pf.pag - pf.rec)} (${pct(c)} comprometido).`] : c > .8 ? ['warn', `${pct(c)} da renda pessoal está comprometida. O ideal é ficar abaixo de 70–80% para conseguir poupar.`] : ['ok', `Sobra pessoal no mês: ${money(pf.rec - pf.pag)} (${pct(1 - c)} da renda). Direcione parte para a reserva.`]);
  }
  if (S.conta !== 'PF' && pj.rec > 0) {
    const ret = all.some(e => mk(e.venc) === k && ((e.conta === 'PJ' && e.cat === 'Pró-labore') || (e.conta === 'PF' && ['Pró-labore', 'Distribuição de lucros'].includes(e.cat))));
    if (!ret) out.push(['warn', 'Nenhuma retirada da empresa registrada neste mês. Defina um pró-labore fixo e lance como despesa da empresa e receita pessoal: isso evita misturar as contas.']);
    const d = das(k);
    if (d && !d.mei && d.valor > 0 && !all.some(e => e.conta === 'PJ' && e.cat === 'Impostos (DAS)' && mk(e.venc) === addM(k, 1))) out.push(['warn', `DAS estimado de ${mNome(k)}: ${money(d.valor)} (alíquota efetiva ${pct2(d.efetiva)}), vence em 20/${k.slice(5) === '12' ? '01' : pad(+k.slice(5) + 1)}. Lance em Relatórios para não esquecer.`]);
  }
  const lr = L.filter(e => late(e) && e.tipo === 'R'), lp = L.filter(e => late(e) && e.tipo === 'P');
  if (lr.length) out.push(['hot', `${money(sum(lr))} em recebimentos atrasados (${lr.length}). Cobre os clientes.`]);
  if (lp.length) out.push(['hot', `${money(sum(lp))} em contas vencidas (${lp.length}): pague logo para evitar juros e multa.`]);
  const pr = proj(L); if (L.length) out.push(pr.min.v < 0 ? ['hot', `O saldo projetado fica negativo em ${dm(pr.min.d)} (${money(pr.min.v)}). Antecipe recebimentos ou renegocie vencimentos.`] : ['ok', `Menor saldo previsto nos próximos 90 dias: ${money(pr.min.v)} em ${dm(pr.min.d)}.`]);
  const cur = agg(L, k).pag, prev = [1, 2, 3].map(i => agg(L, addM(k, -i)).pag).filter(v => v > 0);
  if (prev.length && cur) { const med = prev.reduce((a, b) => a + b, 0) / prev.length, d = cur / med - 1; if (d > .15) out.push(['warn', `Saídas do mês ${pct(d)} acima da média dos meses anteriores (${money(med)}).`]); }
  const cats = byCat(L, k, 'P'), tot = cats.reduce((a, c) => a + c[1], 0); if (cats.length > 2 && cats[0][1] / tot > .35) out.push(['ok', `${esc(cats[0][0])} concentra ${pct(cats[0][1] / tot)} das saídas do mês: é onde uma economia faz mais diferença.`]);
  if (S.conta !== 'PJ') {
    const ds = [1, 2, 3].map(i => agg(all.filter(e => e.conta === 'PF'), addM(mk(TODAY), -i)).pag).filter(v => v > 0);
    if (ds.length) { const med = ds.reduce((a, b) => a + b, 0) / ds.length, res = saldoHoje(all.filter(e => e.conta === 'PF'), 'PF') / med; out.push([res < 3 ? 'warn' : 'ok', `Reserva pessoal cobre ${res.toFixed(1).replace('.', ',')} meses de gastos. A meta comum é de 6 meses.`]); }
  }
  return out;
}

/* ---------- gráficos ---------- */
const nice = m => { const r = m / 4, p = 10 ** Math.floor(Math.log10(r || 1)), f = r / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
function drawFluxo(s) {
  const W = s.clientWidth, H = s.clientHeight; if (!W) return; const L = its(), ks = [...Array(6)].map((_, i) => addM(S.mes, i - 5)), d = ks.map(k => agg(L, k));
  const mx = Math.max(1, ...d.map(x => Math.max(x.rec, x.pag))), st = nice(mx), top = Math.ceil(mx / st) * st, nar = W < 520;
  const pl = nar ? 6 : 52, pr = 6, pt = 26, pb = 28, iw = W - pl - pr, ih = H - pt - pb, y = v => pt + ih - v / top * ih, gw = iw / 6, bw = Math.min(26, gw * .3); let g = '';
  for (let v = 0; v <= top + 1e-9; v += st) { g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>`; if (!nar) g += `<text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mut)">${short(v)}</text>`; }
  d.forEach((x, i) => {
    const c = pl + i * gw + gw / 2, r = x.rec - x.pag, sel = ks[i] === S.mes;
    g += `<rect x="${c - bw - 1}" y="${y(x.rec)}" width="${bw}" height="${ih - (y(x.rec) - pt)}" rx="3" fill="var(--in)"/><rect x="${c + 1}" y="${y(x.pag)}" width="${bw}" height="${ih - (y(x.pag) - pt)}" rx="3" fill="var(--ink)"/>`;
    if (x.rec || x.pag) g += `<text x="${c}" y="${y(Math.max(x.rec, x.pag)) - 7}" text-anchor="middle" font-size="${nar ? 11 : 12}" font-weight="600" fill="${r < 0 ? 'var(--hot)' : 'var(--mut)'}">${r < 0 ? '' : '+'}${short(r)}</text>`;
    g += `<text x="${c}" y="${H - 8}" text-anchor="middle" font-size="12" font-weight="${sel ? 700 : 400}" fill="${sel ? 'var(--ink)' : 'var(--mut)'}">${mLab(ks[i])}</text>`;
  });
  s.innerHTML = g;
}
function drawProj(s) {
  const W = s.clientWidth, H = s.clientHeight; if (!W) return; const { pts, min } = proj(its()), vs = pts.map(p => p[1]);
  let lo = Math.min(0, ...vs), hi = Math.max(...vs); if (hi === lo) hi = lo + 1; const p2 = (hi - lo) * .12; lo = lo < 0 ? lo - p2 : lo; hi += p2;
  const nar = W < 520, pl = nar ? 6 : 52, pr = 10, pt = 18, pb = 28, iw = W - pl - pr, ih = H - pt - pb, x = i => pl + i / 90 * iw, y = v => pt + (hi - v) / (hi - lo) * ih;
  let g = ''; const st = nice(hi - lo);
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) { g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="${Math.abs(v) < 1e-9 ? 'var(--mut)' : 'var(--line)'}"/>`; if (!nar) g += `<text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mut)">${short(v)}</text>`; }
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1)).join('');
  g += `<path d="${line}L${x(90)},${y(Math.max(lo, 0))}L${x(0)},${y(Math.max(lo, 0))}Z" fill="var(--in)" opacity=".12"/><path d="${line}" fill="none" stroke="var(--in)" stroke-width="2.5"/>`;
  [0, 30, 60, 90].forEach(i => g += `<text x="${x(i)}" y="${H - 8}" text-anchor="${i ? i === 90 ? 'end' : 'middle' : 'start'}" font-size="12" fill="var(--mut)">${i ? dm(addD(TODAY, i)) : 'hoje'}</text>`);
  const mi = pts.findIndex(p => p[2] === min.d), mx2 = x(mi), my = y(min.v), anc = mx2 > W * .7 ? 'end' : mx2 < W * .3 ? 'start' : 'middle';
  g += `<circle cx="${mx2}" cy="${my}" r="5" fill="${min.v < 0 ? 'var(--hot)' : 'var(--ink)'}" stroke="var(--bg)" stroke-width="2"/><text x="${mx2}" y="${my + (my > pt + ih - 24 ? -12 : 20)}" text-anchor="${anc}" font-size="12" font-weight="600" fill="${min.v < 0 ? 'var(--hot)' : 'var(--ink)'}">mín. ${short(min.v)} em ${dm(min.d)}</text>`;
  s.innerHTML = g;
}
const ro = new ResizeObserver(es => { for (const e of es) { const s = e.target; if (s.isConnected) (s.dataset.chart === 'fluxo' ? drawFluxo : drawProj)(s); } });

/* ---------- telas ---------- */
const catBars = list => { const t = list.reduce((a, c) => a + c[1], 0), mx = list[0]?.[1] || 1; return `<ul class="bars">${list.slice(0, 8).map(([c, v]) => `<li><span>${esc(c)}</span><span class="num">${money(v)} <small style="color:var(--mut)">${pct(v / t)}</small></span><span class="t"><span style="width:${(v / mx * 100).toFixed(1)}%"></span></span></li>`).join('')}</ul>`; };
function row(e) {
  const st = e.pago ? `${e.tipo === 'R' ? 'Recebido' : 'Pago'}${e.dataPag ? ' ' + dm(e.dataPag) : ''}` : late(e) ? `<span class="late">Vencido em ${dm(e.venc)}</span>` : `Vence ${dm(e.venc)}`;
  return `<li class="it" data-id="${esc(e.id)}"><div class="itc"><button class="chk ${e.pago ? 'on' : ''}" data-pay="${esc(e.id)}" aria-label="${e.pago ? 'Desmarcar' : 'Marcar como ' + (e.tipo === 'R' ? 'recebido' : 'pago')}">${CHECK}</button><button class="itb" data-ed="${esc(e.id)}"><b>${esc(e.desc)}${e.anexo ? CLIP : ''}</b><small><span class="tag">${e.conta === 'PJ' ? 'PJ' : 'PF'}</span>${esc(e.cat)} · ${st}</small></button><span class="v num ${e.tipo}">${e.tipo === 'R' ? '+' : '−'} ${money(e.valor)}</span></div><button class="itdel" data-del="${esc(e.id)}" tabindex="-1">${TRASH}Excluir</button></li>`;
}
function emptyState() { return `<div class="empty"><h2>Nenhum lançamento ainda</h2><p class="note">Comece pelas contas fixas do mês (aluguel, DAS, fornecedores, salário, pró-labore) e informe os saldos atuais em Ajustes.</p><div class="btns" style="justify-content:center"><button class="btn hot" data-act="novo">Lançar o primeiro</button><button class="btn alt" data-act="exemplo">Ver com dados de exemplo</button></div></div>`; }
function vInicio() {
  const L = its(), a = agg(L, S.mes), r = a.rec - a.pag, nm = mNome(S.mes);
  $('#hero').innerHTML = `<div class="lbl">Saldo em caixa hoje${S.conta === 'ALL' ? ' (pessoal + empresa)' : S.conta === 'PF' ? ' · pessoal' : ' · empresa'}</div><div class="big num">${money(saldoHoje(L))}</div>
  <div class="figs"><div><div class="lbl">Resultado de ${nm}</div><div class="fv num">${money(r)}</div></div><div><div class="lbl">A receber</div><div class="fv num">${money(a.rec - a.recOk)}</div></div><div><div class="lbl">A pagar</div><div class="fv num">${money(a.pag - a.pagOk)}</div></div></div>
  <div class="sub">Entradas previstas ${money(a.rec)} · saídas previstas ${money(a.pag)}</div>`;
  if (!S.items.length) return emptyState();
  const lt = L.filter(late).sort((x, y) => x.venc < y.venc ? -1 : 1), nx = L.filter(e => !e.pago && e.venc >= TODAY && e.venc <= addD(TODAY, 7)).sort((x, y) => x.venc < y.venc ? -1 : 1);
  const lb = S.cfg.lastBkp, dias = lb ? Math.round((pd(TODAY) - pd(lb)) / 864e5) : 999;
  const lemb = S.items.length >= 5 && dias > 30 ? `<div class="empty" style="text-align:left"><h3 style="font-size:18px">${lb ? 'Seu último backup tem ' + dias + ' dias' : 'Você ainda não fez backup'}</h3><p class="note">Se o celular for trocado ou o app apagado, só o backup recupera os dados.</p><div class="btns"><button class="btn hot" data-act="bkp">Fazer backup agora</button></div></div>` : '';
  return lemb + `<section class="card"><h2>O que pede atenção</h2><p class="note">Contas vencidas e as que vencem nos próximos 7 dias. Toque no círculo para dar baixa.</p>
  ${lt.length || nx.length ? `<ul class="lst">${[...lt, ...nx].slice(0, 10).map(row).join('')}</ul>` : '<p>Nada vencido nem vencendo esta semana.</p>'}</section>
  <div class="duo"><section class="card"><h2>Entradas × saídas</h2><p class="note">Últimos 6 meses, pelo vencimento. Número acima das barras = resultado do mês.</p>
  <div class="leg"><span><i style="background:var(--in)"></i>Entradas</span><span><i style="background:var(--ink)"></i>Saídas</span></div><div class="fig"><svg data-chart="fluxo" role="img" aria-label="Entradas e saídas por mês"></svg></div></section>
  <section class="card"><h2>Para onde foi o dinheiro</h2><p class="note">Saídas de ${nm} por categoria.</p>${byCat(L, S.mes, 'P').length ? catBars(byCat(L, S.mes, 'P')) : '<p>Sem saídas neste mês.</p>'}</section></div>
  <section class="card"><h2>Leitura do analista</h2><p class="note">Gerada a partir dos seus lançamentos. Não substitui um contador.</p><ul class="ins">${insights().map(([c, t]) => `<li class="${c}">${t}</li>`).join('')}</ul></section>`;
}
function vLanc() {
  const L = its(); let f = S.st === 'venc' ? L.filter(late) : L.filter(e => mk(e.venc) === S.mes);
  if (S.st === 'pend') f = f.filter(e => !e.pago); if (S.st === 'pagos') f = f.filter(e => e.pago); if (S.st === 'R' || S.st === 'P') f = f.filter(e => e.tipo === S.st);
  const q = S.q.trim().toLowerCase(); if (q) f = f.filter(e => (e.desc + ' ' + e.cat + ' ' + (e.obs || '')).toLowerCase().includes(q));
  f.sort((a, b) => a.venc < b.venc ? -1 : a.venc > b.venc ? 1 : a.tipo < b.tipo ? 1 : -1);
  const ent = sum(f.filter(e => e.tipo === 'R')), sai = sum(f.filter(e => e.tipo === 'P'));
  $('#hero').innerHTML = `<div class="lbl">${S.st === 'venc' ? 'Todos os vencidos' : 'Lançamentos de ' + mNome(S.mes)}</div><div class="figs"><div><div class="lbl">Entradas</div><div class="fv num">${money(ent)}</div></div><div><div class="lbl">Saídas</div><div class="fv num">${money(sai)}</div></div><div><div class="lbl">Saldo</div><div class="fv num">${money(ent - sai)}</div></div></div>`;
  if (!S.items.length) return emptyState();
  let h = '', last = ''; for (const e of f) { if (e.venc !== last) { last = e.venc; h += `${h ? '</ul>' : ''}<div class="dh">${DOW[pd(e.venc).getDay()]}, ${dm(e.venc)}</div><ul class="lst">`; } h += row(e); } if (h) h += '</ul>';
  const ch = [['todos', 'Todos'], ['pend', 'Pendentes'], ['pagos', 'Pagos'], ['venc', 'Vencidos'], ['R', 'Só entradas'], ['P', 'Só saídas']];
  return `<input class="srch" type="search" id="q" placeholder="Buscar por descrição ou categoria" value="${esc(S.q)}"><div class="chips">${ch.map(([v, t]) => `<button data-st="${v}" aria-pressed="${S.st === v}">${t}</button>`).join('')}</div>${h || '<p class="note" style="margin-top:20px">Nenhum lançamento com esses filtros.</p>'}
  <div class="btns" style="margin-top:20px"><button class="btn alt" data-act="extrato">Importar extrato do banco</button></div>`;
}
function vRel() {
  const ks = [...Array(6)].map((_, i) => addM(S.mes, i - 5)), b = S.base, all = S.items, nm = mNome(S.mes);
  const pj = all.filter(e => e.conta === 'PJ'), pf = all.filter(e => e.conta === 'PF');
  const sm = (list, k, fn) => list.filter(e => inMes(e, k, b) && fn(e)).reduce((a, e) => a + e.valor, 0);
  const a = agg(its(), S.mes, b);
  $('#hero').innerHTML = `<div class="lbl">Resultado de ${nm} · ${b === 'prev' ? 'previsto (pelo vencimento)' : 'realizado (pelo pagamento)'}</div><div class="big num">${money(a.rec - a.pag)}</div><div class="seg" style="margin-top:14px"><button data-base="prev" aria-pressed="${b === 'prev'}">Previsto</button><button data-base="real" aria-pressed="${b === 'real'}">Realizado</button></div>`;
  let h = ''; const th = `<thead><tr><th></th>${ks.map(k => `<th>${mLab(k)}</th>`).join('')}<th>Total</th></tr></thead>`;
  const line = (lab, vals, cls = '', ind = false) => { const t = vals.reduce((x, y) => x + y, 0); return `<tr class="${cls}${t < 0 && cls ? ' neg' : ''}"><td class="${ind ? 'ind' : ''}">${esc(lab)}</td>${[...vals, t].map(v => `<td class="num n">${v ? short(v) : '—'}</td>`).join('')}</tr>`; };
  if (S.conta !== 'PF') {
    const d = das();
    if (S.cfg.regime === 'nenhum') h += `<section class="card"><h2>DAS estimado</h2><p class="note">Informe o regime da empresa (Simples Nacional ou MEI) em Ajustes para ver a estimativa do imposto do mês.</p></section>`;
    else if (d) h += `<section class="card"><h2>DAS estimado · ${nm}</h2><p class="note">${d.mei ? 'MEI paga um valor fixo por mês.' : `${esc(ANEXOS[S.cfg.regime].nome)}. ${d.proporcional ? 'Menos de 12 meses de histórico: a receita de 12 meses foi proporcionalizada.' : ''} Estimativa: confirme o valor no PGDAS com o seu contador.`}</p>
      <div class="kv">${d.mei ? '' : `<span>Receita bruta 12 meses (RBT12)</span><b class="num">${money(d.rbt12)}</b><span>Faixa ${d.faixa} · alíquota nominal ${pct2(d.nominal)}</span><b class="num">− ${money(d.deduzir)}</b><span>Alíquota efetiva</span><b class="num">${pct2(d.efetiva)}</b><span>Receita de ${nm}</span><b class="num">${money(d.recMes)}</b>`}<span>DAS a pagar (vence 20/${pad(+addM(S.mes, 1).slice(5))})</span><b class="num" style="font-size:20px">${money(d.valor)}</b></div>
      ${d.acimaLimite ? '<p class="late" style="margin-top:10px">Receita acima do limite do Simples (R$ 4,8 milhões): fale com o contador.</p>' : ''}
      <div class="btns"><button class="btn" data-act="lancadas">Lançar DAS como conta a pagar</button></div></section>`;
    const R = ks.map(k => sm(pj, k, e => e.tipo === 'R')), I = ks.map(k => sm(pj, k, e => e.tipo === 'P' && e.cat === 'Impostos (DAS)')), C = ks.map(k => sm(pj, k, e => e.tipo === 'P' && e.cat === 'Fornecedores / mercadorias')), PL = ks.map(k => sm(pj, k, e => e.tipo === 'P' && e.cat === 'Pró-labore')), O = ks.map(k => sm(pj, k, e => e.tipo === 'P' && !['Impostos (DAS)', 'Fornecedores / mercadorias', 'Pró-labore'].includes(e.cat)));
    const RL = R.map((v, i) => v - I[i]), LB = RL.map((v, i) => v - C[i]), RO = LB.map((v, i) => v - O[i]), RLq = RO.map((v, i) => v - PL[i]);
    const tR = R.reduce((x, y) => x + y, 0), tRL = RLq.reduce((x, y) => x + y, 0);
    h += `<section class="card"><h2>DRE simplificada · empresa</h2><p class="note">Demonstrativo de resultado dos últimos 6 meses. Margem líquida no período: <b>${pct(tR ? tRL / tR : NaN)}</b>.</p><div class="scroll"><table>${th}<tbody>
    ${line('Receita bruta', R)}${line('(−) Impostos', I.map(v => -v), '', true)}${line('= Receita líquida', RL, 's')}${line('(−) Custo de mercadorias', C.map(v => -v), '', true)}${line('= Lucro bruto', LB, 's')}${line('(−) Despesas operacionais', O.map(v => -v), '', true)}${line('= Resultado operacional', RO, 's')}${line('(−) Pró-labore', PL.map(v => -v), '', true)}${line('= Resultado líquido', RLq, 's')}
    <tr><td>Margem líquida</td>${RLq.map((v, i) => `<td class="num">${R[i] ? pct(v / R[i]) : '—'}</td>`).join('')}<td class="num">${pct(tR ? tRL / tR : NaN)}</td></tr></tbody></table></div></section>`;
  }
  if (S.conta !== 'PJ') {
    const cr = [...new Set(pf.filter(e => e.tipo === 'R').map(e => e.cat))], cp = [...new Set(pf.filter(e => e.tipo === 'P').map(e => e.cat))];
    const RT = ks.map(k => sm(pf, k, e => e.tipo === 'R')), PT = ks.map(k => sm(pf, k, e => e.tipo === 'P')), SO = RT.map((v, i) => v - PT[i]);
    const tRT = RT.reduce((x, y) => x + y, 0);
    h += `<section class="card"><h2>Orçamento pessoal</h2><p class="note">Receitas e gastos pessoais por categoria, últimos 6 meses.</p><div class="scroll"><table>${th}<tbody>
    ${cr.map(c => line(c, ks.map(k => sm(pf, k, e => e.tipo === 'R' && e.cat === c)), '', true)).join('')}${line('Total de receitas', RT, 's')}
    ${cp.map(c => line(c, ks.map(k => -sm(pf, k, e => e.tipo === 'P' && e.cat === c)), '', true)).join('')}${line('Total de gastos', PT.map(v => -v), 's')}${line('= Sobra do mês', SO, 's')}
    <tr><td>Taxa de poupança</td>${SO.map((v, i) => `<td class="num">${RT[i] ? pct(v / RT[i]) : '—'}</td>`).join('')}<td class="num">${pct(tRT ? SO.reduce((x, y) => x + y, 0) / tRT : NaN)}</td></tr></tbody></table></div></section>`;
  }
  const pr = proj(its()), n30 = its().filter(e => !e.pago && e.venc <= addD(TODAY, 30));
  h += `<section class="card"><h2>Fluxo de caixa projetado</h2><p class="note">Saldo de hoje somado a tudo que vence nos próximos 90 dias (vencidos entram como hoje). Saldo em ${dm(addD(TODAY, 90))}: <b class="num">${money(pr.end)}</b>.</p><div class="fig"><svg data-chart="proj" role="img" aria-label="Projeção de saldo para 90 dias"></svg></div>
  <div class="tot"><div>A receber em 30 dias<b class="num">${money(sum(n30.filter(e => e.tipo === 'R')))}</b></div><div>A pagar em 30 dias<b class="num">${money(sum(n30.filter(e => e.tipo === 'P')))}</b></div><div>Menor saldo<b class="num">${money(pr.min.v)}</b></div></div></section>
  <section class="card"><h2>Exportar</h2><p class="note">Relatório em PDF do mês para o contador, ou planilha CSV para abrir no Excel.</p><div class="btns"><button class="btn" data-act="pdf">Relatório PDF de ${nm}</button><button class="btn alt" data-act="csvmes">CSV do mês</button><button class="btn alt" data-act="csvall">CSV completo</button></div></section>`;
  return h;
}
function vAj() {
  $('#hero').innerHTML = `<div class="lbl">Ajustes</div><div class="sub" style="margin-top:4px">Os lançamentos ficam guardados só neste aparelho, num banco de dados do próprio app${N.platform === 'ios' ? ', e entram no backup do iCloud do iPhone' : N.platform === 'android' ? ', e entram no backup automático do Google' : ''}.</div>`;
  const ex = S.items.filter(e => e.ex).length, c = S.cfg, bu = botUrl();
  const reg = [['nenhum', 'Não calcular'], ['mei', 'MEI (valor fixo)'], ...Object.entries(ANEXOS).map(([k, v]) => [k, 'Simples · ' + v.nome])];
  return `<section class="card"><h2>Saldos iniciais</h2><p class="note">Quanto havia nas contas antes do primeiro lançamento. O saldo de hoje soma a isso tudo o que já foi pago e recebido.</p>
  <div class="two"><label class="fld"><span>Pessoal (PF)</span><input id="sPF" inputmode="decimal" value="${esc(String(c.saldoPF || 0).replace('.', ','))}"></label><label class="fld"><span>Empresa (PJ)</span><input id="sPJ" inputmode="decimal" value="${esc(String(c.saldoPJ || 0).replace('.', ','))}"></label></div>
  <div class="btns"><button class="btn" data-act="saldos">Salvar saldos</button></div></section>

  <section class="card"><h2>Segurança</h2><p class="note">Pede Face ID, digital ou o código do celular para abrir o app.</p>
  <label class="ck"><input type="checkbox" id="cLock" ${c.lock ? 'checked' : ''} ${N.isNative ? '' : 'disabled'}><span>Bloquear com ${N.isNative ? (S.bio || 'biometria') : 'biometria (só no app instalado)'}</span></label>${N.isNative && !S.bio ? '<p class="note">Este celular não tem digital, rosto nem senha de tela cadastrados. Cadastre nas configurações do celular para usar o bloqueio.</p>' : ''}<p class="note">Pede de novo quando o app fica mais de 1 minuto em segundo plano.</p></section>

  <section class="card"><h2>Avisos de vencimento</h2><p class="note">Notificações no próprio celular, sem internet: na véspera e no dia do vencimento, e um lembrete de backup todo dia 1º.</p>
  <label class="ck"><input type="checkbox" id="cAv" ${c.avisos ? 'checked' : ''}><span>Avisar contas a pagar e a receber</span></label>
  <div class="two"><label class="fld"><span>Horário</span><select id="cAvH">${[7, 8, 9, 10, 12, 14, 18, 20].map(h => `<option value="${h}" ${+c.avisoHora === h ? 'selected' : ''}>${h}h</option>`).join('')}</select></label>
  <label class="fld"><span>Antecedência</span><select id="cAvD">${[[0, 'Só no dia'], [1, '1 dia antes'], [2, '2 dias antes'], [3, '3 dias antes']].map(([v, t]) => `<option value="${v}" ${+c.avisoDias === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div></section>

  <section class="card"><h2>Lançar pelo Telegram</h2>
  ${!bu ? `<p class="note">Informe o endereço do robô (quem instalou o app tem esse endereço).</p>` : c.tgOk ? `<p><span class="pill on">Conectado</span></p><p class="note">Mande mensagens como “paguei 150 de luz da empresa” ou “recebi 2.300 do cliente dia 10”. Elas entram aqui quando o app é aberto.</p>` : `<p class="note">Conecte o seu Telegram para lançar mandando mensagens ao robô.</p>`}
  <label class="fld"><span>Endereço do robô</span><input id="cBot" inputmode="url" autocapitalize="off" placeholder="https://caixa-bot.exemplo.workers.dev" value="${esc(c.botUrl || CONF.botUrl || '')}"></label>
  ${S.tgCode ? `<p style="margin-top:14px">No Telegram, envie para o robô:</p><div class="code">/conectar ${esc(S.tgCode)}</div><p class="note">O código vale 15 minutos. Depois toque em “Verificar conexão”.</p>` : ''}
  <div class="btns">${c.tgOk ? `<button class="btn alt" data-act="tgsync">Buscar mensagens agora</button><button class="btn alt" data-act="tgoff">Desconectar</button>` : `<button class="btn" data-act="tgpair">${S.tgCode ? 'Gerar novo código' : 'Conectar Telegram'}</button>${S.tgCode ? '<button class="btn alt" data-act="tgcheck">Verificar conexão</button>' : ''}`}</div></section>

  <section class="card"><h2>Impostos da empresa</h2><p class="note">Usado para estimar o DAS do mês em Relatórios.</p>
  <label class="fld"><span>Regime</span><select id="cReg">${reg.map(([v, t]) => `<option value="${v}" ${c.regime === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
  ${c.regime === 'mei' ? `<label class="fld"><span>Valor mensal do DAS-MEI</span><input id="cMei" inputmode="decimal" value="${esc(String(c.meiValor || '').replace('.', ','))}"></label>` : ''}
  <div class="btns"><button class="btn alt" data-act="salvaimp">Salvar</button></div></section>

  <section class="card"><h2>Extrato do banco</h2><p class="note">Importe o extrato (OFX ou CSV, baixado pelo app ou site do banco). O app dá baixa nas contas que batem e sugere lançamentos para o resto.</p>
  <div class="btns"><button class="btn alt" data-act="extrato">Importar extrato</button></div></section>

  <section class="card"><h2>Backup</h2><p class="note">${c.lastBkp ? 'Último backup: ' + dmy(c.lastBkp) + '.' : 'Nenhum backup feito ainda.'} O arquivo inclui os comprovantes. Salve no iCloud Drive, Google Drive ou mande para você mesmo no WhatsApp.</p>
  <div class="btns"><button class="btn" data-act="bkp">Fazer backup</button><button class="btn alt" data-act="rest">Restaurar de arquivo</button></div></section>

  <section class="card"><h2>Dados de exemplo</h2><p class="note">${ex ? `${ex} lançamentos de exemplo carregados.` : 'Carregue 6 meses fictícios de uma pequena loja e de uma pessoa para ver tudo funcionando.'}</p>
  <div class="btns">${ex ? '<button class="btn alt" data-act="tiraex">Remover exemplos</button>' : '<button class="btn alt" data-act="exemplo">Carregar exemplos</button>'}</div></section>
  <section class="card"><h2>Apagar tudo</h2><p class="note">Remove todos os ${S.items.length} lançamentos e comprovantes. Não dá para desfazer: faça um backup antes.</p><div class="btns"><button class="btn ${S.wipeArm ? 'hot' : 'alt'}" data-act="wipe">${S.wipeArm ? 'Confirmar: apagar tudo' : 'Apagar todos os lançamentos'}</button></div></section>
  <p class="note" style="text-align:center;margin-top:18px">Fluxora ${esc(CONF.build ? 'versão 1.0.' + CONF.build : 'versão de desenvolvimento')}</p>`;
}
function render() {
  try { localStorage.setItem('fin-ui', JSON.stringify({ tab: S.tab, conta: S.conta })); } catch (e) {}
  $('#mes').textContent = MESL[+S.mes.slice(5) - 1] + ' ' + S.mes.slice(0, 4);
  document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.conta === S.conta));
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
  $('#sync').textContent = S.cfg.tgOk ? 'Telegram conectado' : 'Dados neste aparelho';
  const fq = document.activeElement && document.activeElement.id === 'q', pos = fq ? document.activeElement.selectionStart : 0;
  ro.disconnect();
  if (!S.ready) { $('#hero').innerHTML = ''; $('#main').innerHTML = '<p class="note" style="margin-top:24px">Abrindo seus dados…</p>'; return; }
  $('#main').innerHTML = ({ inicio: vInicio, lanc: vLanc, rel: vRel, aj: vAj }[S.tab])();
  document.querySelectorAll('svg[data-chart]').forEach(s => ro.observe(s));
  if (fq) { const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }
  document.querySelector('.fab').hidden = S.tab === 'aj';
  document.querySelector('.fabmic').hidden = S.tab === 'aj';
}

/* ---------- formulário ---------- */
const F = $('#frm');
function fillCats(sel) { const c = CATS[S.fc][S.ft]; F.cat.innerHTML = c.map(x => `<option>${esc(x)}</option>`).join('') + (sel && !c.includes(sel) ? `<option>${esc(sel)}</option>` : ''); if (sel) F.cat.value = sel; }
function renderAnexo() {
  const b = S.anexo !== undefined ? S.anexo : S.anexoPrev;
  $('#fanx').innerHTML = b ? `<img src="data:image/jpeg;base64,${b}" alt="Comprovante" data-act="ver"><button type="button" class="btn alt" data-act="foto">Trocar</button><button type="button" class="btn alt" data-act="semfoto">Remover</button>` : `<button type="button" class="btn alt" data-act="foto">Adicionar foto do comprovante</button>`;
}
function syncForm() {
  document.querySelectorAll('#ftipo button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.ft));
  document.querySelectorAll('#fconta button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.fc));
  $('#lpago').textContent = S.ft === 'R' ? 'Já foi recebido' : 'Já foi pago'; $('#wpag').hidden = !F.pago.checked;
  $('#wrep').hidden = !!S.edit; $('#wn').hidden = F.rep.value === 'nao'; $('#wgrp').hidden = !(S.edit && S.edit.grupo);
  $('#wbol').hidden = !!S.edit || S.ft === 'R'; $('#bscan').hidden = !N.isNative;
  $('#bdel').hidden = !S.edit; $('#bdel').innerHTML = TRASH + 'Excluir lançamento'; $('#bdel').className = 'btn del';
}
async function openForm(e) {
  S.edit = e || null; S.delArm = false; S.ft = e ? e.tipo : 'P'; S.fc = e ? e.conta : (S.conta === 'ALL' ? 'PF' : S.conta); S.anexo = undefined; S.anexoPrev = null;
  $('#ftitle').textContent = e ? 'Editar lançamento' : 'Novo lançamento'; F.reset(); $('#wcod').hidden = true; $('#fouvi').hidden = true;
  F.forma.innerHTML = FORMAS.map(x => `<option>${x}</option>`).join(''); fillCats(e && e.cat);
  F.desc.value = e ? e.desc : ''; F.valor.value = e ? e.valor.toFixed(2).replace('.', ',') : ''; F.venc.value = e ? e.venc : (mk(TODAY) === S.mes ? TODAY : S.mes + '-01');
  F.forma.value = e && FORMAS.includes(e.forma) ? e.forma : 'Pix'; F.pago.checked = !!(e && e.pago); F.dataPag.value = e && e.dataPag || TODAY; F.obs.value = e && e.obs || '';
  syncForm(); renderAnexo(); $('#sheet').hidden = false;
  if (e && e.anexo) { S.anexoPrev = await N.db.getAnexo(e.id).catch(() => null); renderAnexo(); }
}
const closeForm = () => { $('#sheet').hidden = true; S.edit = null; S.anexo = undefined; S.anexoPrev = null; };
function aplicaBoleto(cod) {
  const b = lerBoleto(cod, TODAY);
  if (!b) { toast('Código inválido: confira se tem 44, 47 ou 48 números'); return false; }
  if (b.tipo === 'bancario' && !b.ok) toast('Atenção: o dígito verificador não confere. Confira os dados.');
  S.ft = 'P';
  const cat = categoriaDoBoleto(b, S.fc); fillCats(cat && CATS[S.fc].P.includes(cat) ? cat : F.cat.value);
  if (b.valor) F.valor.value = b.valor.toFixed(2).replace('.', ',');
  if (b.venc) F.venc.value = b.venc;
  if (!F.desc.value) F.desc.value = b.tipo === 'bancario' ? 'Boleto ' + b.banco : 'Conta · ' + b.origem;
  F.forma.value = 'Boleto';
  F.obs.value = (F.obs.value ? F.obs.value + '\n' : '') + 'Código: ' + b.codigo;
  syncForm(); $('#wcod').hidden = true;
  toast(b.valor ? `Boleto lido: ${money(b.valor)}${b.venc ? ' · vence ' + dm(b.venc) : ''}` : 'Boleto lido: confira valor e vencimento');
  return true;
}
F.addEventListener('submit', async ev => {
  ev.preventDefault(); const valor = parseVal(F.valor.value); if (valor <= 0) { toast('Informe um valor maior que zero'); return; }
  const base = { tipo: S.ft, conta: S.fc, cat: F.cat.value, desc: F.desc.value.trim() || F.cat.value, valor, venc: F.venc.value || TODAY, forma: F.forma.value, obs: F.obs.value.trim(), pago: F.pago.checked, dataPag: F.pago.checked ? (F.dataPag.value || TODAY) : '' };
  const arr = [];
  if (S.edit) {
    const e = { ...S.edit, ...base }; arr.push(e);
    if (F.grp.checked && e.grupo) S.items.filter(x => x.grupo === e.grupo && x.id !== e.id && !x.pago && x.venc > e.venc).forEach(x => arr.push({ ...x, tipo: e.tipo, conta: e.conta, cat: e.cat, valor: e.valor, forma: e.forma }));
  } else {
    const rep = F.rep.value, n = rep === 'nao' ? 1 : Math.max(2, Math.min(60, parseInt(F.n.value) || 2)), g = n > 1 ? uid() : '';
    for (let i = 0; i < n; i++) { const e = { ...base, id: uid() + i, grupo: g, venc: addMD(base.venc, i), criado: TODAY }; if (rep === 'parc') e.desc = `${base.desc} (${i + 1}/${n})`; if (i > 0) { e.pago = false; e.dataPag = ''; } arr.push(e); }
  }
  const alvo = arr[0], anexo = S.anexo;
  if (anexo !== undefined) alvo.anexo = !!anexo;
  closeForm();
  try { if (anexo) await N.db.putAnexo(alvo.id, anexo); else if (anexo === null) await N.db.delAnexo(alvo.id); } catch (e) { toast('Não foi possível salvar a foto'); alvo.anexo = false; }
  if (await putMany(arr)) toast(arr.length > 1 ? `${arr.length} lançamentos salvos` : 'Lançamento salvo');
});
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeForm(); });
$('#simp').addEventListener('click', e => { if (e.target.id === 'simp') { S.imp = null; $('#simp').hidden = true; } });
$('#sver').addEventListener('click', e => { if (e.target.id === 'sver') $('#sver').hidden = true; });
$('#svoz').addEventListener('click', e => { if (e.target.id === 'svoz') fecharVoz(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'vin') { e.preventDefault(); const t = e.target.value.trim(); if (t) usarFrase(t, false); } });
F.addEventListener('change', e => { if (['pago', 'rep'].includes(e.target.name)) syncForm(); });

/* ---------- lançamento por voz dentro do app ---------- */
const VZ = { on: false, texto: '', t: null, max: null, fim: false };
const vstat = t => { $('#vstat').textContent = t; };
function micOn(on) { VZ.on = on; $('#vmic').classList.toggle('on', on); $('#vmic').setAttribute('aria-label', on ? 'Parar e usar' : 'Começar a ouvir'); }
async function abrirVoz() {
  $('#vtexto').textContent = ''; $('#vin').value = ''; vstat(''); $('#svoz').hidden = false;
  $('#vver').textContent = 'versão 1.0.' + (CONF.build || 'dev');
  if (await N.voice.available()) ouvir(); else vstat('Reconhecimento de voz indisponível aqui. Digite a frase abaixo.');
}
async function ouvir() {
  if (VZ.on) { terminar(); return; }
  try { if (!(await N.voice.perm())) { vstat('Permita o microfone e o reconhecimento de voz nos ajustes do celular.'); return; } }
  catch (e) { vstat('Não consegui pedir acesso ao microfone.'); return; }
  VZ.texto = ''; VZ.fim = false; $('#vtexto').textContent = ''; micOn(true); vstat('Ouvindo… fale o lançamento');
  clearTimeout(VZ.max); VZ.max = setTimeout(terminar, 20000);
  try {
    await N.voice.start(t => {                       // texto parcial enquanto a pessoa fala
      VZ.texto = t; $('#vtexto').textContent = '“' + t + '”';
      clearTimeout(VZ.t); VZ.t = setTimeout(terminar, 1800);   // 1,8 s de silêncio encerra
    }, () => { if (VZ.on) terminar(); });
  } catch (e) {
    VZ.fim = true; clearTimeout(VZ.t); clearTimeout(VZ.max); micOn(false);
    const m = String((e && e.message) || e || '');
    vstat(/cancel|no match|didn.t understand|7|nenhum/i.test(m) ? 'Não entendi. Toque no microfone e fale de novo.' : 'Não consegui usar o microfone: ' + m);
  }
}
async function terminar() {
  if (VZ.fim) return; VZ.fim = true;
  clearTimeout(VZ.t); clearTimeout(VZ.max); micOn(false);
  N.voice.stop();                    // não espera: em alguns Android o 'parar' nunca responde
  if (!VZ.texto.trim()) { vstat('Não ouvi nada. Toque no microfone e tente de novo.'); return; }
  $('#vin').value = VZ.texto.trim();          // se algo falhar, basta tocar em Usar
  vstat('Entendi! Abrindo o lançamento…');
  usarFrase(VZ.texto, true);
}
function fecharVoz() { if (VZ.on) { VZ.fim = true; clearTimeout(VZ.t); clearTimeout(VZ.max); micOn(false); N.voice.stop(); } $('#svoz').hidden = true; }
async function usarFrase(texto, falado) {
  try { await montarDaFrase(texto, falado); }
  catch (e) { $('#svoz').hidden = false; vstat('Erro ao abrir o lançamento: ' + ((e && e.message) || e) + '. Toque em Usar.'); }
}
async function montarDaFrase(texto, falado) {
  const p = parse(texto, { hoje: TODAY, padrao: S.conta === 'PJ' ? 'PJ' : 'PF' });
  if (!p.valor) { vstat('Não achei o valor. Tente: “paguei 150 de luz da empresa”.'); return; }
  $('#svoz').hidden = true;
  await openForm();
  S.ft = p.tipo; S.fc = p.conta; fillCats(CATS[p.conta][p.tipo].includes(p.cat) ? p.cat : undefined);
  F.desc.value = p.desc; F.valor.value = p.valor.toFixed(2).replace('.', ','); F.venc.value = p.venc;
  if (p.forma && FORMAS.includes(p.forma)) F.forma.value = p.forma;
  F.pago.checked = p.pago; F.dataPag.value = p.dataPag || TODAY;
  $('#ftitle').textContent = 'Confira e salve';
  $('#fouvi').textContent = (falado ? '🎙️ ' : '⌨️ ') + '“' + texto.trim() + '”'; $('#fouvi').hidden = false;
  syncForm();
}

/* ---------- fotos ---------- */
async function reduzFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = url; });
    const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .6).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- avisos (notificações locais) ---------- */
const nid = s => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h) % 2000000000 + 1000; };
let schT;
function sched() { clearTimeout(schT); schT = setTimeout(doSched, 1500); }
async function doSched() {
  if (!N.isNative) return;
  try {
    if (!S.cfg.avisos) { await N.notify.reschedule([]); return; }
    const hora = +S.cfg.avisoHora || 9, ant = +S.cfg.avisoDias, now = new Date(), fim = addD(TODAY, 60);
    const by = {};
    for (const e of S.items) if (!e.pago && e.venc >= TODAY && e.venc <= fim) (by[e.venc] = by[e.venc] || []).push(e);
    const out = [];
    const txt = l => l.slice(0, 4).map(e => `${e.tipo === 'R' ? 'Receber' : 'Pagar'}: ${e.desc} ${money(e.valor)}`).join('\n') + (l.length > 4 ? `\n+${l.length - 4} lançamentos` : '');
    for (const [d, l] of Object.entries(by)) {
      const at0 = pd(d); at0.setHours(hora, 0, 0, 0);
      if (at0 > now) out.push({ id: nid('d' + d), at: at0, title: l.length > 1 ? `${l.length} contas vencem hoje` : `Vence hoje: ${l[0].desc}`, body: txt(l) });
      if (ant > 0) { const at1 = new Date(at0); at1.setDate(at1.getDate() - ant); if (at1 > now) out.push({ id: nid('a' + d), at: at1, title: ant === 1 ? `Amanhã vence${l.length > 1 ? 'm ' + l.length + ' contas' : ': ' + l[0].desc}` : `Em ${ant} dias vence${l.length > 1 ? 'm ' + l.length + ' contas' : ': ' + l[0].desc}`, body: txt(l) }); }
    }
    out.sort((a, b) => a.at - b.at);
    const lista = out.slice(0, 58);
    const b1 = new Date(now.getFullYear(), now.getMonth() + 1, 1, hora, 0, 0);
    lista.push({ id: 999, at: b1, title: 'Hora do backup do Fluxora', body: 'Abra o app › Ajustes › Fazer backup. Leva 10 segundos.' });
    await N.notify.reschedule(lista);
  } catch (e) { /* sem permissão ou sem suporte: ignora */ }
}

/* ---------- Telegram ---------- */
async function tgFetch(path, opt = {}) {
  const r = await fetch(botUrl() + path, { ...opt, headers: { 'content-type': 'application/json', ...(S.cfg.tgToken ? { authorization: 'Bearer ' + S.cfg.tgToken } : {}), ...(opt.headers || {}) } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
let syncing = false;
async function syncTg(manual) {
  if (syncing || !S.cfg.tgOk || !S.cfg.tgToken || !botUrl()) return;
  syncing = true;
  try {
    const j = await tgFetch('/sync');
    const adds = [], dels = [];
    for (const it of j.items || []) {
      if (it.op === 'add') { const e = clean({ ...it.e, origem: 'telegram', criado: TODAY }); if (e) adds.push(e); }
      else if (it.op === 'del' && it.id) dels.push(String(it.id));
    }
    if (adds.length) await putMany(adds);
    const dd = dels.filter(id => S.items.some(x => x.id === id)); if (dd.length) await delMany(dd);
    if ((j.items || []).length) await tgFetch('/ack', { method: 'POST', body: JSON.stringify({ keys: j.items.map(i => i.key) }) });
    if (adds.length || dd.length) toast(`Telegram: ${adds.length} novo(s)${dd.length ? ', ' + dd.length + ' removido(s)' : ''}`);
    else if (manual) toast('Nenhuma mensagem nova');
  } catch (e) { if (manual) toast('Não foi possível falar com o robô'); }
  syncing = false;
}

/* ---------- PDF ---------- */
async function gerarPDF() {
  const doc = await N.newPdf(); if (!doc) { toast('PDF indisponível aqui'); return; }
  const k = S.mes, L = its(), ms = L.filter(e => mk(e.venc) === k).sort((a, b) => a.venc < b.venc ? -1 : 1), a = agg(L, k);
  const T = s => String(s).replace(/−/g, '-').replace(/[–—]/g, '-').replace(/ /g, ' ');
  const W = 210, M = 14; let y = 16;
  const nova = () => { doc.addPage(); y = 16; };
  const precisa = h => { if (y + h > 285) nova(); };
  const txt = (s, x, opt = {}) => { doc.setFont('helvetica', opt.b ? 'bold' : 'normal'); doc.setFontSize(opt.s || 10); doc.setTextColor(...(opt.c || [16, 34, 58])); doc.text(T(s), x, y, { align: opt.a || 'left', maxWidth: opt.w }); };
  const tit = s => { precisa(14); y += 4; txt(s, M, { b: 1, s: 13 }); y += 2; doc.setDrawColor(79, 179, 232); doc.setLineWidth(.6); doc.line(M, y, W - M, y); y += 6; };
  const kv = (l, v, b) => { precisa(6); txt(l, M, { b }); txt(v, W - M, { a: 'right', b }); y += 6; };
  doc.setFillColor(79, 179, 232); doc.rect(0, 0, W, 30, 'F'); y = 13;
  txt('Fluxora · finanças PF e PJ', M, { b: 1, s: 18, c: [8, 25, 44] }); y += 8;
  txt(`Relatório de ${MESL[+k.slice(5) - 1]} de ${k.slice(0, 4)} · ${S.conta === 'ALL' ? 'pessoal + empresa' : S.conta === 'PF' ? 'pessoal' : 'empresa'} · gerado em ${dmy(TODAY)}`, M, { s: 10, c: [8, 25, 44] }); y = 42;
  tit('Resumo do mês');
  kv('Entradas previstas', money(a.rec)); kv('Saídas previstas', money(a.pag)); kv('Resultado previsto', money(a.rec - a.pag), 1);
  kv('Recebido', money(a.recOk)); kv('Pago', money(a.pagOk)); kv('A receber', money(a.rec - a.recOk)); kv('A pagar', money(a.pag - a.pagOk)); kv('Saldo em caixa hoje', money(saldoHoje(L)), 1);
  if (S.conta !== 'PF') {
    const pj = S.items.filter(e => e.conta === 'PJ' && mk(e.venc) === k), s2 = f => sum(pj.filter(f));
    const R = s2(e => e.tipo === 'R'), I = s2(e => e.tipo === 'P' && e.cat === 'Impostos (DAS)'), C = s2(e => e.tipo === 'P' && e.cat === 'Fornecedores / mercadorias'), PL = s2(e => e.tipo === 'P' && e.cat === 'Pró-labore'), O = s2(e => e.tipo === 'P' && !['Impostos (DAS)', 'Fornecedores / mercadorias', 'Pró-labore'].includes(e.cat));
    tit('DRE simplificada · empresa');
    kv('Receita bruta', money(R)); kv('(-) Impostos', money(-I)); kv('= Receita líquida', money(R - I), 1); kv('(-) Custo de mercadorias', money(-C)); kv('= Lucro bruto', money(R - I - C), 1);
    kv('(-) Despesas operacionais', money(-O)); kv('(-) Pró-labore', money(-PL)); kv('= Resultado líquido', money(R - I - C - O - PL), 1); kv('Margem líquida', R ? pct((R - I - C - O - PL) / R) : '-');
    const d = das(k); if (d && d.valor) kv(d.mei ? 'DAS-MEI do mês' : `DAS estimado (alíquota efetiva ${pct2(d.efetiva)})`, money(d.valor));
  }
  const cats = byCat(L, k, 'P'); if (cats.length) { tit('Saídas por categoria'); const t = sum(cats, c => c[1]); for (const [c, v] of cats) kv(`${c} (${pct(v / t)})`, money(v)); }
  tit(`Lançamentos (${ms.length})`);
  const cols = [[M, 'Venc.'], [M + 16, 'Descrição'], [M + 82, 'Categoria'], [M + 128, 'Conta'], [M + 142, 'Situação'], [W - M, 'Valor']];
  const head = () => { cols.forEach(([x, l], i) => txt(l, x, { b: 1, s: 9, c: [86, 104, 125], a: i === 5 ? 'right' : 'left' })); y += 5; };
  head();
  for (const e of ms) {
    if (y > 282) { nova(); head(); }
    const st = e.pago ? (e.tipo === 'R' ? 'Recebido' : 'Pago') : late(e) ? 'Vencido' : 'Pendente';
    const d = [dm(e.venc), e.desc.slice(0, 38), e.cat.slice(0, 26), e.conta, st, (e.tipo === 'R' ? '+ ' : '- ') + money(e.valor)];
    cols.forEach(([x], i) => txt(d[i], x, { s: 9, a: i === 5 ? 'right' : 'left', c: i === 4 && st === 'Vencido' ? [200, 90, 20] : [16, 34, 58] }));
    y += 5;
  }
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`Página ${i} de ${n}`, W - M, 292, { align: 'right' }); }
  const b64 = doc.output('datauristring').split(',')[1];
  await N.shareFile(`Fluxora-${k}.pdf`, b64, 'application/pdf', true);
}

/* ---------- importação de extrato ---------- */
// Bancos brasileiros costumam gerar OFX em Windows-1252 (ANSI); tenta UTF-8 e cai para 1252.
async function lerTexto(f) {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
function renderImp() {
  const I = S.imp; if (!I) return;
  const rows = I.rows, sel = rows.filter(r => r.on).length;
  const alvoDesc = id => { const e = S.items.find(x => x.id === id); return e ? `${e.desc} (${dm(e.venc)})` : ''; };
  $('#impc').innerHTML = `<h2>Importar extrato</h2><p class="note">${esc(I.nome)} · ${rows.length} movimentações. Marque o que deve entrar.</p>
  <div class="ctl"><div class="seg" id="iconta"><button type="button" data-ic="PF" aria-pressed="${I.conta === 'PF'}">Pessoal</button><button type="button" data-ic="PJ" aria-pressed="${I.conta === 'PJ'}">Empresa</button></div>
  <label class="ck" style="margin:0"><input type="checkbox" id="iinv" ${I.inv ? 'checked' : ''}><span>Fatura de cartão (inverter sinais)</span></label></div>
  <div style="margin-top:8px">${rows.map((r, i) => `<div class="irow"><input type="checkbox" data-ir="${i}" ${r.on ? 'checked' : ''} ${r.acao === 'dup' ? 'disabled' : ''}><div><b style="font-weight:500">${esc(r.desc)}</b><small>${dm(r.data)} · ${r.acao === 'dup' ? 'Já importado' : r.acao === 'baixar' ? `<span class="ok">Dar baixa em: ${esc(alvoDesc(r.alvo))}</span>` : 'Novo · ' + esc(guessCat(r.desc, I.conta, r.tipo))}</small></div><span class="v num ${r.tipo}">${r.tipo === 'R' ? '+' : '−'} ${money(r.valor)}</span></div>`).join('')}</div>
  <div class="btns"><button class="btn" type="button" data-act="impok" ${sel ? '' : 'disabled'}>Aplicar ${sel}</button><button class="btn alt" type="button" data-act="impx">Cancelar</button></div>`;
}
function recalcImp() {
  const I = S.imp;
  const trans = I.raw.map(t => I.inv ? { ...t, tipo: t.tipo === 'R' ? 'P' : 'R' } : t);
  I.rows = conciliar(trans, S.items.filter(e => e.conta === I.conta)).map(r => ({ ...r, on: r.acao !== 'dup' }));
  renderImp();
}
async function aplicaImp() {
  const I = S.imp, arr = [];
  for (const r of I.rows.filter(r => r.on && r.acao !== 'dup')) {
    if (r.acao === 'baixar') { const e = S.items.find(x => x.id === r.alvo); if (e) arr.push({ ...e, pago: true, dataPag: r.data, ext: r.fitid }); }
    else arr.push({ id: uid() + arr.length, tipo: r.tipo, conta: I.conta, cat: guessCat(r.desc, I.conta, r.tipo), desc: r.desc, valor: r.valor, venc: r.data, pago: true, dataPag: r.data, forma: '', obs: 'Importado do extrato', grupo: '', ext: r.fitid, criado: TODAY });
  }
  S.imp = null; $('#simp').hidden = true;
  if (arr.length && await putMany(arr)) toast(`${arr.length} movimentações aplicadas`);
}

/* ---------- backup, CSV, exemplos ---------- */
const csv = list => ['Vencimento;Tipo;Conta;Categoria;Descrição;Valor;Status;Data pagamento;Forma;Observação', ...list.slice().sort((a, b) => a.venc < b.venc ? -1 : 1).map(e => [dmy(e.venc), e.tipo === 'R' ? 'Receber' : 'Pagar', e.conta, e.cat, e.desc, (sg(e) * e.valor).toFixed(2).replace('.', ','), e.pago ? 'Pago' : late(e) ? 'Vencido' : 'Pendente', dmy(e.dataPag), e.forma || '', e.obs || ''].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';'))].join('\n');
function clean(e) {
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  if (!e || typeof e !== 'object' || !['R', 'P'].includes(e.tipo) || !['PF', 'PJ'].includes(e.conta) || !ok.test(e.venc) || !(+e.valor > 0)) return null;
  return { id: String(e.id || uid()).replace(/[^\w.~:@+-]/g, '').slice(0, 60) || uid(), tipo: e.tipo, conta: e.conta, cat: String(e.cat || 'Outras despesas').slice(0, 60), desc: String(e.desc || '').slice(0, 80) || String(e.cat || 'Lançamento'), valor: Math.round(+e.valor * 100) / 100, venc: e.venc, pago: !!e.pago, dataPag: ok.test(e.dataPag) ? e.dataPag : '', forma: String(e.forma || '').slice(0, 30), obs: String(e.obs || '').slice(0, 300), grupo: String(e.grupo || '').slice(0, 40), ex: !!e.ex, ext: String(e.ext || '').slice(0, 80), origem: String(e.origem || '').slice(0, 20), anexo: !!e.anexo, criado: ok.test(e.criado) ? e.criado : '' };
}
async function backup() {
  const anexos = {};
  for (const e of S.items.filter(x => x.anexo)) { const b = await N.db.getAnexo(e.id).catch(() => null); if (b) anexos[e.id] = b; }
  const cfg = { ...S.cfg }; delete cfg.tgToken; delete cfg.tgOk;
  const ok = await N.shareFile(`backup-fluxora-${TODAY}.json`, JSON.stringify({ app: 'caixa-pf-pj', v: 2, data: TODAY, cfg, items: S.items, anexos }), 'application/json', false);
  if (ok) { S.cfg.lastBkp = TODAY; await saveCfg(); toast('Backup gerado'); }
}
async function importText(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { toast('Arquivo de backup inválido'); return; }
  const arr = (Array.isArray(d) ? d : d.items || []).map(clean).filter(Boolean);
  if (!arr.length) { toast('Nenhum lançamento válido encontrado'); return; }
  if (d.cfg) { for (const k of ['saldoPF', 'saldoPJ', 'meiValor']) if (k in d.cfg) S.cfg[k] = +d.cfg[k] || 0; for (const k of ['regime', 'botUrl']) if (typeof d.cfg[k] === 'string') S.cfg[k] = d.cfg[k]; await saveCfg(); }
  if (d.anexos && typeof d.anexos === 'object') for (const [id, b] of Object.entries(d.anexos)) if (typeof b === 'string' && /^[\w+/=]+$/.test(b.slice(0, 100))) await N.db.putAnexo(id, b).catch(() => {});
  if (await putMany(arr)) toast(`${arr.length} lançamentos restaurados`);
}
function sample() {
  const out = [], R = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100, cur = mk(TODAY);
  for (let k = -4; k <= 1; k++) {
    const m = addM(cur, k);
    const add = (tipo, conta, cat, desc, valor, day, forma = 'Pix') => { const venc = `${m}-${pad(day)}`, pago = venc < TODAY && !(k === 0 && desc === 'Serviço de instalação'); out.push({ id: uid() + out.length, tipo, conta, cat, desc, valor, venc, pago, dataPag: pago ? venc : '', forma, obs: '', grupo: '', ex: true }); };
    const v1 = R(9e3, 13e3), v2 = R(7e3, 11e3), sv = R(2500, 4500);
    add('R', 'PJ', 'Vendas', 'Vendas 1ª quinzena', v1, 15, 'Cartão de débito'); add('R', 'PJ', 'Vendas', 'Vendas 2ª quinzena', v2, 28, 'Cartão de débito'); add('R', 'PJ', 'Serviços', 'Serviço de instalação', sv, 5, 'Boleto');
    add('P', 'PJ', 'Fornecedores / mercadorias', 'Fornecedor principal', R(5e3, 7500), 10, 'Boleto'); add('P', 'PJ', 'Fornecedores / mercadorias', 'Fornecedor secundário', R(2500, 4e3), 22, 'Boleto');
    add('P', 'PJ', 'Impostos (DAS)', 'DAS Simples Nacional', Math.round((v1 + v2 + sv) * 6) / 100, 20, 'Boleto'); add('P', 'PJ', 'Aluguel', 'Aluguel da loja', 3500, 5, 'Boleto'); add('P', 'PJ', 'Contabilidade', 'Escritório de contabilidade', 650, 10);
    add('P', 'PJ', 'Água, luz e internet', 'Energia e internet', R(480, 620), 12, 'Débito automático'); add('P', 'PJ', 'Taxas e tarifas', 'Taxas da maquininha', Math.round((v1 + v2) * 2.5) / 100, 28, 'Débito automático'); add('P', 'PJ', 'Pró-labore', 'Pró-labore do sócio', 5e3, 5, 'Transferência');
    add('R', 'PF', 'Salário', 'Salário', 8500, 5, 'Transferência'); add('R', 'PF', 'Pró-labore', 'Pró-labore da empresa', 5e3, 5, 'Transferência');
    add('P', 'PF', 'Moradia', 'Aluguel e condomínio', 2800, 10, 'Boleto'); add('P', 'PF', 'Alimentação', 'Supermercado', R(1400, 1900), 8, 'Cartão de crédito'); add('P', 'PF', 'Alimentação', 'Restaurantes e delivery', R(400, 750), 20, 'Cartão de crédito');
    add('P', 'PF', 'Transporte', 'Combustível e apps', R(550, 800), 15, 'Cartão de crédito'); add('P', 'PF', 'Saúde', 'Plano de saúde', 480, 10, 'Boleto'); add('P', 'PF', 'Educação', 'Curso de inglês', 390, 15);
    add('P', 'PF', 'Lazer', 'Lazer', R(300, 800), 25); add('P', 'PF', 'Assinaturas', 'Streaming e apps', 119.9, 18, 'Cartão de crédito'); add('P', 'PF', 'Cartão de crédito', 'Fatura do cartão', R(1800, 2600), 12, 'Boleto');
  }
  return out;
}

/* ---------- bloqueio ---------- */
let authing = false;
async function unlock() {
  if (authing) return;                       // evita abrir dois pedidos de digital ao mesmo tempo
  authing = true; S.authing = true;
  const r = await N.lock.auth('Desbloquear o Fluxora');
  authing = false; setTimeout(() => { S.authing = false; }, 2000);   // a janela da biometria pausa/retoma o app
  if (r === true) { S.locked = false; S.pausedAt = 0; $('#lock').hidden = true; syncTg(); }
  else if (r && r.erro) toast('Biometria: ' + r.erro);
}
function setLockTxt() { const b = document.querySelector('#lock [data-act=unlock]'); if (b) b.textContent = S.bio && S.bio !== 'código do celular' ? 'Desbloquear com ' + S.bio : 'Desbloquear'; }
function lockNow() { if (S.cfg.lock && N.isNative && !S.locked) { S.locked = true; $('#lock').hidden = false; unlock(); } }

/* ---------- ações ---------- */
document.addEventListener('click', async ev => {
  const t = ev.target.closest('button,img[data-act]');
  if (Date.now() - swipeAt < 350) { ev.preventDefault(); return; }
  if (!t || !t.closest('.it.sw')) fecharSwipe();
  if (!t) return; const d = t.dataset;
  if (d.del) { fecharSwipe(); await excluir([d.del]); }
  else if (d.conta) { S.conta = d.conta; render(); }
  else if (d.tab) { S.tab = d.tab; S.wipeArm = false; render(); scrollTo(0, 0); }
  else if (d.st) { S.st = d.st; render(); }
  else if (d.base) { S.base = d.base; render(); }
  else if (d.ic) { S.imp.conta = d.ic; recalcImp(); }
  else if (d.ed) { const e = S.items.find(x => x.id === d.ed); if (e) openForm(e); }
  else if (d.pay) { const e = S.items.find(x => x.id === d.pay); if (e) { const n = { ...e, pago: !e.pago, dataPag: e.pago ? '' : TODAY }; if (await putMany([n])) toast(n.pago ? (n.tipo === 'R' ? 'Marcado como recebido' : 'Marcado como pago') : 'Voltou para pendente'); } }
  else if (t.closest('#ftipo') && d.v) { S.ft = d.v; fillCats(); syncForm(); }
  else if (t.closest('#fconta') && d.v) { S.fc = d.v; fillCats(); syncForm(); }
  else switch (d.act) {
    case 'prev': S.mes = addM(S.mes, -1); render(); break;
    case 'next': S.mes = addM(S.mes, 1); render(); break;
    case 'novo': openForm(); break;
    case 'voz': abrirVoz(); break;
    case 'vmic': ouvir(); break;
    case 'vusar': { const t = $('#vin').value.trim(); if (t) usarFrase(t, false); else vstat('Digite a frase, por exemplo: mercado 50 pessoal'); } break;
    case 'vfechar': fecharVoz(); break;
    case 'fechar': closeForm(); break;
    case 'excluir': { const e = S.edit, ids = [e.id]; if (F.grp.checked && e.grupo) S.items.filter(x => x.grupo === e.grupo && !x.pago && x.venc > e.venc).forEach(x => ids.push(x.id)); closeForm(); await excluir(ids); } break;
    case 'toastAcao': { const f = tAcao; tAcao = null; $('#toast').classList.remove('on', 'act'); if (f) f(); } break;
    case 'scan': try { const c = await N.scan(); if (c) aplicaBoleto(c); } catch (e) { toast(e.message || 'Não foi possível abrir a câmera'); } break;
    case 'digcod': $('#wcod').hidden = false; $('#fcod').focus(); break;
    case 'usacod': aplicaBoleto($('#fcod').value); break;
    case 'foto': $('#ffoto').click(); break;
    case 'semfoto': S.anexo = null; renderAnexo(); break;
    case 'ver': $('#verimg').src = t.src; $('#sver').hidden = false; break;
    case 'fecharver': $('#sver').hidden = true; break;
    case 'exemplo': { toast('Carregando exemplos…'); if (await putMany(sample())) { S.tab = 'inicio'; render(); toast('Exemplos carregados'); } } break;
    case 'tiraex': await delMany(S.items.filter(e => e.ex).map(e => e.id)); toast('Exemplos removidos'); break;
    case 'wipe': if (!S.wipeArm) { S.wipeArm = true; render(); break; } S.wipeArm = false; await N.db.wipe(); S.items = []; render(); sched(); toast('Lançamentos apagados'); break;
    case 'saldos': S.cfg.saldoPF = parseVal($('#sPF').value); S.cfg.saldoPJ = parseVal($('#sPJ').value); await saveCfg(); toast('Saldos salvos'); break;
    case 'salvaimp': S.cfg.regime = $('#cReg').value; if ($('#cMei')) S.cfg.meiValor = parseVal($('#cMei').value); await saveCfg(); toast('Regime salvo'); break;
    case 'lancadas': { const dd = das(); if (!dd || !dd.valor) { toast('Sem receita no mês para estimar'); break; } const nm = addM(S.mes, 1); const venc = nm + '-20'; if (S.items.some(e => e.conta === 'PJ' && e.cat === 'Impostos (DAS)' && mk(e.venc) === nm)) { toast('Já existe um DAS lançado para ' + mLab(nm)); break; } await putMany([{ id: uid(), tipo: 'P', conta: 'PJ', cat: 'Impostos (DAS)', desc: `DAS ${mLab(S.mes)}${dd.mei ? '' : ' (estimado)'}`, valor: dd.valor, venc, pago: false, dataPag: '', forma: 'Boleto', obs: dd.mei ? '' : `Alíquota efetiva ${pct2(dd.efetiva)} sobre ${money(dd.recMes)}`, grupo: '', criado: TODAY }]); toast('DAS lançado para ' + dm(venc)); } break;
    case 'bkp': await backup(); break;
    case 'rest': $('#fimp').click(); break;
    case 'extrato': $('#fext').click(); break;
    case 'impok': await aplicaImp(); break;
    case 'impx': S.imp = null; $('#simp').hidden = true; break;
    case 'csvmes': N.shareFile(`fluxora-${S.mes}.csv`, '﻿' + csv(its().filter(e => mk(e.venc) === S.mes)), 'text/csv', false); break;
    case 'csvall': N.shareFile(`fluxora-completo-${TODAY}.csv`, '﻿' + csv(its()), 'text/csv', false); break;
    case 'pdf': try { await gerarPDF(); } catch (e) { toast('Erro ao gerar o PDF'); } break;
    case 'unlock': unlock(); break;
    case 'tgpair': {
      const url = ($('#cBot').value || '').trim().replace(/\/+$/, '');
      if (!/^https:\/\//.test(url)) { toast('Informe o endereço do robô (começa com https://)'); break; }
      const tok = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
      const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
      S.cfg.botUrl = url; S.cfg.tgToken = tok; S.cfg.tgOk = false;
      try { await tgFetch('/pair', { method: 'POST', body: JSON.stringify({ code, token: tok }) }); S.tgCode = code; await saveCfg(); }
      catch (e) { toast('Não consegui falar com o robô. Confira o endereço.'); }
    } break;
    case 'tgcheck': try { const j = await tgFetch('/status'); if (j.linked) { S.cfg.tgOk = true; S.tgCode = ''; await saveCfg(); toast('Telegram conectado'); syncTg(); } else toast('Ainda não conectado: envie o código ao robô'); } catch (e) { toast('Não consegui falar com o robô'); } break;
    case 'tgsync': syncTg(true); break;
    case 'tgoff': try { await tgFetch('/unlink', { method: 'POST', body: '{}' }); } catch (e) {} S.cfg.tgOk = false; S.cfg.tgToken = ''; await saveCfg(); toast('Telegram desconectado'); break;
  }
});
document.addEventListener('change', async e => {
  const id = e.target.id;
  if (id === 'fimp' && e.target.files[0]) { const t = await lerTexto(e.target.files[0]); e.target.value = ''; await importText(t); }
  else if (id === 'fext' && e.target.files[0]) {
    const f = e.target.files[0]; e.target.value = '';
    if (/\.(pdf|xlsx?|png|jpe?g)$/i.test(f.name)) { toast('Use o extrato em OFX ou CSV (no app do banco: exportar extrato › OFX)'); return; }
    let t; try { t = await lerTexto(f); } catch (er) { toast('Não consegui abrir o arquivo'); return; }
    const raw = lerExtrato(t, f.name);
    if (!raw.length) { toast(/<OFX|OFXHEADER/i.test(t) ? 'O OFX não tem movimentações no período' : 'Não encontrei movimentações nesse arquivo (use OFX ou CSV)'); return; }
    S.imp = { nome: f.name, raw, conta: S.conta === 'PJ' ? 'PJ' : 'PF', inv: false }; recalcImp(); $('#simp').hidden = false;
  }
  else if (id === 'iinv') { S.imp.inv = e.target.checked; recalcImp(); }
  else if (e.target.dataset.ir !== undefined) { S.imp.rows[+e.target.dataset.ir].on = e.target.checked; renderImp(); }
  else if (id === 'ffoto' && e.target.files[0]) { try { S.anexo = await reduzFoto(e.target.files[0]); renderAnexo(); } catch (er) { toast('Não foi possível ler a imagem'); } e.target.value = ''; }
  else if (id === 'cLock') {
    if (e.target.checked) { if (!(await N.lock.available())) { toast('Ative a biometria ou um código de bloqueio no celular primeiro'); e.target.checked = false; return; } S.authing = true; const ok = await N.lock.auth('Confirmar o bloqueio'); setTimeout(() => { S.authing = false; }, 2000); if (ok !== true) { if (ok && ok.erro) toast('Biometria: ' + ok.erro); e.target.checked = false; return; } }
    S.cfg.lock = e.target.checked; S.cfg.lockDef = true; await saveCfg(); toast(S.cfg.lock ? 'Bloqueio ativado' : 'Bloqueio desativado');
  }
  else if (id === 'cAv') { if (e.target.checked && N.isNative && !(await N.notify.perm())) { toast('Permita as notificações nos ajustes do celular'); e.target.checked = false; } S.cfg.avisos = e.target.checked; await saveCfg(); sched(); }
  else if (id === 'cAvH' || id === 'cAvD') { S.cfg.avisoHora = +$('#cAvH').value; S.cfg.avisoDias = +$('#cAvD').value; await saveCfg(); sched(); }
  else if (id === 'cReg') { S.cfg.regime = e.target.value; await saveCfg(); }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#sheet').hidden) closeForm(); $('#sver').hidden = true; } });

/* ---------- botão voltar (Android) ---------- */
let ultimoVoltar = 0;
function voltar(podeSair = true) {
  if (S.locked) { if (podeSair) N.exitApp(); return; }
  if (!$('#svoz').hidden) { fecharVoz(); return; }
  if (!$('#sver').hidden) { $('#sver').hidden = true; return; }
  if (!$('#simp').hidden) { S.imp = null; $('#simp').hidden = true; return; }
  if (!$('#sheet').hidden) { if (!$('#wcod').hidden) { $('#wcod').hidden = true; return; } closeForm(); return; }
  if (S.wipeArm || S.tgCode) { S.wipeArm = false; S.tgCode = ''; render(); return; }
  if (S.tab === 'lanc' && (S.q || S.st !== 'todos')) { S.q = ''; S.st = 'todos'; render(); return; }
  if (S.tab !== 'inicio') { S.tab = 'inicio'; render(); scrollTo(0, 0); return; }
  if (S.mes !== mk(TODAY)) { S.mes = mk(TODAY); render(); return; }
  if (!podeSair) return;
  if (Date.now() - ultimoVoltar < 2500) { N.exitApp(); return; }
  ultimoVoltar = Date.now(); toast('Toque em voltar de novo para sair');
}
N.onBack(() => voltar(true));
// iPhone não tem botão voltar: deslizar o dedo da borda esquerda para a direita faz o mesmo (sem sair do app)
{
  let sx = null, sy = 0;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX < 28 ? t.clientX : null; sy = t.clientY; }, { passive: true });
  document.addEventListener('touchend', e => { if (sx === null) return; const t = e.changedTouches[0]; if (t.clientX - sx > 80 && Math.abs(t.clientY - sy) < 70) voltar(false); sx = null; }, { passive: true });
}
window.__voltar = voltar;

/* ---------- arrastar o lançamento para a esquerda: botão Excluir ---------- */
let swipeAt = 0;
function fecharSwipe(menos) { document.querySelectorAll('.it.sw').forEach(li => { if (li !== menos) { li.classList.remove('sw'); li.querySelector('.itc').style.transform = ''; } }); }
(() => {
  let li = null, x0 = 0, y0 = 0, dx = 0, modo = '', aberto = false;
  document.addEventListener('touchstart', e => {
    const l = e.target.closest('.it'); if (!l || e.target.closest('.itdel')) { li = null; return; }
    const t = e.touches[0]; if (t.clientX < 28) { li = null; return; }      // borda esquerda é o "voltar" do iPhone
    li = l; x0 = t.clientX; y0 = t.clientY; dx = 0; modo = ''; aberto = l.classList.contains('sw');
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!li) return; const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
    if (!modo) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; modo = Math.abs(mx) > Math.abs(my) ? 'h' : 'v'; if (modo === 'h') fecharSwipe(li); }
    if (modo !== 'h') return;
    dx = Math.max(-110, Math.min(0, mx + (aberto ? -96 : 0)));
    const c = li.querySelector('.itc'); c.style.transition = 'none'; c.style.transform = `translateX(${dx}px)`; li.classList.add('sw');
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!li || modo !== 'h') { li = null; return; }
    const c = li.querySelector('.itc'); c.style.transition = '';
    if (dx < -44) { c.style.transform = 'translateX(-96px)'; li.classList.add('sw'); } else { c.style.transform = ''; li.classList.remove('sw'); }
    swipeAt = Date.now(); li = null;
  }, { passive: true });
})();

/* ---------- início ---------- */
N.onPause(() => { commitDel(); if (!S.authing && !S.locked) S.pausedAt = Date.now(); });
N.onResume(() => {
  if (S.authing) return;                     // volta da janela de biometria: não é uma reabertura do app
  TODAY = ymd(new Date());
  const longe = S.pausedAt && Date.now() - S.pausedAt > 60000;
  S.pausedAt = 0;
  if (S.cfg.lock && longe) lockNow();
  else if (!S.locked) syncTg();
  render();
});
(async () => {
  render();
  try {
    await N.db.init();
    S.cfg = { ...CFG0, ...(await N.db.getCfg()) };
    S.items = (await N.db.all()).map(clean).filter(Boolean);
  } catch (e) { toast('Erro ao abrir o banco de dados: ' + (e.message || e)); }
  S.ready = true;
  if (N.isNative) {
    S.bio = await N.lock.tipo();
    // primeira abertura desta versão: liga o bloqueio sozinho se o celular tiver biometria ou senha
    if (!S.cfg.lockDef && S.bio) { S.cfg.lock = true; S.cfg.lockDef = true; await saveCfg(); setTimeout(() => toast(`Bloqueio com ${S.bio} ativado. Dá para desligar em Ajustes.`, null, null, 5000), 1500); }
  }
  setLockTxt();
  if (S.cfg.lock) lockNow();
  render();
  if (S.cfg.avisos && N.isNative) { await N.notify.perm().catch(() => false); }
  sched();
  if (!S.locked) syncTg();
})();
