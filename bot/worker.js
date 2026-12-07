// Robô do Telegram do app Caixa (Cloudflare Workers + KV).
// Os lançamentos ficam numa fila temporária até o app buscar; depois são apagados daqui.
import { parse } from '../shared/parse.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...CORS } });
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const money = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const dm = s => s.slice(8) + '/' + s.slice(5, 7);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function auth(req, env) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!/^[0-9a-f]{48}$/.test(t)) return null;
  const h = await sha(t);
  const v = await env.KV.get('tok:' + h, 'json');
  return v ? { h, ...v } : null;
}
async function send(env, chat, text) {
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true })
  });
}

const AJUDA = `Mande o lançamento em uma frase, por exemplo:

• <i>paguei 150 de luz da empresa</i>
• <i>mercado 245,90 no cartão</i>
• <i>recebi 2.300 do cliente João dia 10</i>
• <i>boleto fornecedor 3.450 vence 15/12</i>
• <i>salário 8500</i>

O que eu entendo:
• <b>pessoal ou empresa</b>: escreva “empresa”, “loja” ou “pj” para a empresa. Sem isso uso o padrão.
• <b>data</b>: hoje, ontem, amanhã, “dia 10” ou 10/12.
• <b>pago ou pendente</b>: “paguei/recebi” = já pago; “pagar/vence/boleto” = pendente.

Comandos:
/padrao pf ou /padrao pj – muda a conta padrão
desfazer – apaga o último lançamento
/ajuda – esta mensagem

Os lançamentos aparecem no app Caixa quando ele for aberto.`;

async function telegram(update, env) {
  const msg = update.message || update.edited_message;
  if (!msg || !msg.text) return;
  const chat = msg.chat.id, text = msg.text.trim();
  const st = await env.KV.get('chat:' + chat, 'json');
  const cmd = text.toLowerCase();

  const m = cmd.match(/^\/(?:start|conectar)(?:@\w+)?\s+(\d{6})$/);
  if (m) {
    const h = await env.KV.get('pair:' + m[1]);
    if (!h) return send(env, chat, 'Código inválido ou expirado. Gere outro no app: Ajustes › Lançar pelo Telegram.');
    if (st && st.h && st.h !== h) await env.KV.delete('tok:' + st.h);
    await env.KV.put('chat:' + chat, JSON.stringify({ h, padrao: (st && st.padrao) || 'PF' }));
    await env.KV.put('tok:' + h, JSON.stringify({ chat }));
    await env.KV.delete('pair:' + m[1]);
    return send(env, chat, '✅ Conectado ao app Caixa!\n\n' + AJUDA);
  }
  if (!st) return send(env, chat, 'Olá! Para começar, abra o app Caixa › Ajustes › Lançar pelo Telegram › Conectar, e me envie o código assim:\n\n/conectar 123456');
  if (/^\/(start|ajuda|help)/.test(cmd)) return send(env, chat, AJUDA);
  const p = cmd.match(/^\/padrao(?:@\w+)?\s*(pf|pj|pessoal|empresa)?$/);
  if (p) {
    if (!p[1]) return send(env, chat, `Conta padrão: <b>${st.padrao === 'PJ' ? 'empresa' : 'pessoal'}</b>. Use /padrao pf ou /padrao pj.`);
    st.padrao = /pj|empresa/.test(p[1]) ? 'PJ' : 'PF';
    await env.KV.put('chat:' + chat, JSON.stringify(st));
    return send(env, chat, `Conta padrão agora é <b>${st.padrao === 'PJ' ? 'empresa' : 'pessoal'}</b>.`);
  }
  if (/^\/?desfazer$/.test(cmd)) {
    if (!st.last) return send(env, chat, 'Não há lançamento recente para desfazer.');
    const key = `q:${st.h}:${st.last}`;
    if (await env.KV.get(key)) { await env.KV.delete(key); }
    else { await env.KV.put(`q:${st.h}:del-${st.last}`, JSON.stringify({ op: 'del', id: st.last }), { expirationTtl: 60 * 86400 }); }
    st.last = ''; await env.KV.put('chat:' + chat, JSON.stringify(st));
    return send(env, chat, '↩️ Último lançamento desfeito.');
  }
  if (text.startsWith('/')) return send(env, chat, 'Comando desconhecido. Envie /ajuda.');

  const e = parse(text, { hoje: hoje(), padrao: st.padrao || 'PF' });
  if (!e.valor) return send(env, chat, 'Não achei o valor 🤔 Tente assim: <i>paguei 150 de luz da empresa</i>');
  e.id = 'tg' + uid();
  await env.KV.put(`q:${st.h}:${e.id}`, JSON.stringify({ op: 'add', e }), { expirationTtl: 60 * 86400 });
  st.last = e.id; await env.KV.put('chat:' + chat, JSON.stringify(st));
  const status = e.pago ? (e.tipo === 'R' ? 'recebido em ' : 'pago em ') + dm(e.venc) : 'vence ' + dm(e.venc);
  return send(env, chat,
    `✅ <b>${e.tipo === 'R' ? 'A receber' : 'A pagar'}</b> · ${e.conta === 'PJ' ? 'Empresa' : 'Pessoal'}\n` +
    `${esc(e.desc)} — <b>${money(e.valor)}</b>\n${esc(e.cat)} · ${status}${e.forma ? ' · ' + esc(e.forma) : ''}\n\n<i>Errado? Responda “desfazer”.</i>`);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

    if (path === '/tg' && req.method === 'POST') {
      if (req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      try { await telegram(await req.json(), env); } catch (e) { console.log('erro', e && e.stack); }
      return new Response('ok');
    }
    if (path === '/pair' && req.method === 'POST') {
      const { code, token } = await req.json().catch(() => ({}));
      if (!/^\d{6}$/.test(code || '') || !/^[0-9a-f]{48}$/.test(token || '')) return J({ error: 'invalid' }, 400);
      await env.KV.put('pair:' + code, await sha(token), { expirationTtl: 900 });
      return J({ ok: true });
    }
    if (path === '/status') { const a = await auth(req, env); return J({ linked: !!a }); }
    if (path === '/sync' && req.method === 'GET') {
      const a = await auth(req, env); if (!a) return J({ error: 'unauthorized' }, 401);
      const list = await env.KV.list({ prefix: `q:${a.h}:` });
      const items = [];
      for (const k of list.keys) { const v = await env.KV.get(k.name, 'json'); if (v) items.push({ key: k.name, ...v }); }
      return J({ items });
    }
    if (path === '/ack' && req.method === 'POST') {
      const a = await auth(req, env); if (!a) return J({ error: 'unauthorized' }, 401);
      const { keys } = await req.json().catch(() => ({}));
      for (const k of (keys || []).slice(0, 200)) if (typeof k === 'string' && k.startsWith(`q:${a.h}:`)) await env.KV.delete(k);
      return J({ ok: true });
    }
    if (path === '/unlink' && req.method === 'POST') {
      const a = await auth(req, env); if (!a) return J({ error: 'unauthorized' }, 401);
      await env.KV.delete('tok:' + a.h); await env.KV.delete('chat:' + a.chat);
      return J({ ok: true });
    }
    if (path === '/') return new Response('Robô do Caixa no ar.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return J({ error: 'not found' }, 404);
  }
};
