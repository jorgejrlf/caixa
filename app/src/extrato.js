// Lê extratos bancários (OFX ou CSV) e cruza com os lançamentos pendentes.
import { parseNumBR } from '../../shared/parse.js';

const pad = n => String(n).padStart(2, '0');
const hash = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

function num(s) {
  s = String(s || '').replace(/R\$|\s/gi, '');
  let neg = /^-|-$|^\(.*\)$/.test(s) || /D$/i.test(s);
  s = s.replace(/[()\-+DdCc]/g, '');
  if (!s) return NaN;
  let v;
  if (/,\d{1,2}$/.test(s)) v = parseNumBR(s);
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) v = parseFloat(s.replace(/,/g, ''));
  else v = parseNumBR(s);
  return neg ? -v : v;
}

function data(s) {
  s = String(s || '').trim();
  let m;
  if ((m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { let y = +m[3]; if (y < 100) y += 2000; return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  return '';
}

export function parseOFX(txt) {
  const out = [];
  const blocks = txt.split(/<STMTTRN>/i).slice(1);
  for (const b0 of blocks) {
    const b = b0.split(/<\/STMTTRN>/i)[0];
    const tag = t => { const m = b.match(new RegExp('<' + t + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
    const v = num(tag('TRNAMT').replace(',', '.').replace(/\.(?=.*\.)/g, ''));
    const d = data(tag('DTPOSTED'));
    if (!d || !isFinite(v) || !v) continue;
    const desc = [tag('NAME'), tag('MEMO')].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' - ') || 'Movimentação';
    out.push({ data: d, valor: Math.abs(Math.round(v * 100) / 100), tipo: v < 0 ? 'P' : 'R', desc: desc.slice(0, 80), fitid: 'ofx:' + (tag('FITID') || hash(d + v + desc)) });
  }
  return out;
}

function splitCSV(line, sep) {
  const r = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === sep && !q) { r.push(cur); cur = ''; }
    else cur += c;
  }
  r.push(cur);
  return r.map(x => x.trim());
}

export function parseCSV(txt) {
  const lines = txt.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const first = lines[0];
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  let rows = lines.map(l => splitCSV(l, sep));
  // encontra a linha de cabeçalho (primeira com mais de 2 colunas que não tem data)
  let hi = rows.findIndex(r => r.length > 2 && !r.some(c => data(c)));
  if (hi < 0) hi = -1;
  const head = hi >= 0 ? rows[hi].map(c => c.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')) : [];
  const body = rows.slice(hi + 1).filter(r => r.some(c => data(c)));
  if (!body.length) return [];
  const n = Math.max(...body.map(r => r.length));
  const find = re => head.findIndex(h => re.test(h));
  const score = f => [...Array(n)].map((_, i) => body.filter(r => f(r[i] || '')).length);
  const best = arr => arr.indexOf(Math.max(...arr));
  let ci = find(/^data|date|dt\b/); if (ci < 0) ci = best(score(c => !!data(c)));
  let cd = find(/descri|histor|lancamento|memo|titulo|title|estabelecimento|detalhe/);
  let cv = find(/^valor|value|amount|quantia|montante/);
  const cDeb = find(/debito|saida/), cCred = find(/credito|entrada/);
  if (cv < 0 && cDeb < 0) cv = best(score(c => /\d/.test(c) && isFinite(num(c)) && !data(c)).map((s, i) => i === ci ? -1 : s));
  if (cd < 0) cd = best([...Array(n)].map((_, i) => i === ci || i === cv ? -1 : body.reduce((a, r) => a + (r[i] || '').replace(/[\d.,\-\/R$\s]/g, '').length, 0)));
  const out = [];
  for (const r of body) {
    const d = data(r[ci]);
    let v = cv >= 0 ? num(r[cv]) : (num(r[cCred]) || 0) - Math.abs(num(r[cDeb]) || 0);
    if (!d || !isFinite(v) || !v) continue;
    const desc = (r[cd] || 'Movimentação').slice(0, 80);
    if (/saldo/i.test(desc)) continue;
    out.push({ data: d, valor: Math.abs(Math.round(v * 100) / 100), tipo: v < 0 ? 'P' : 'R', desc, fitid: 'csv:' + hash(d + '|' + v + '|' + desc) });
  }
  return out;
}

export function lerExtrato(txt, nome = '') {
  if (/<OFX>|<STMTTRN>/i.test(txt) || /\.ofx$/i.test(nome)) return parseOFX(txt);
  return parseCSV(txt);
}

const dias = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;

// Para cada transação: 'dup' (já importada), 'baixar' (bate com um pendente) ou 'novo'.
export function conciliar(trans, items) {
  const usados = new Set(), ext = new Set(items.map(e => e.ext).filter(Boolean));
  return trans.map(t => {
    if (ext.has(t.fitid)) return { ...t, acao: 'dup' };
    let m = null, md = 99;
    for (const e of items) {
      if (e.pago || e.tipo !== t.tipo || usados.has(e.id) || Math.abs(e.valor - t.valor) > 0.01) continue;
      const d = dias(e.venc, t.data);
      if (d <= 7 && d < md) { m = e; md = d; }
    }
    if (m) { usados.add(m.id); return { ...t, acao: 'baixar', alvo: m.id }; }
    return { ...t, acao: 'novo' };
  });
}
