// Lê código de barras (44 dígitos) ou linha digitável (47/48 dígitos) de boletos brasileiros.
const only = s => String(s || '').replace(/\D/g, '');
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const BANCOS = { '001': 'Banco do Brasil', '033': 'Santander', '041': 'Banrisul', '070': 'BRB', '077': 'Inter', '104': 'Caixa', '208': 'BTG', '212': 'Original', '237': 'Bradesco', '260': 'Nubank', '290': 'PagBank', '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '389': 'Mercantil', '422': 'Safra', '623': 'Pan', '633': 'Rendimento', '655': 'Votorantim', '748': 'Sicredi', '756': 'Sicoob' };
const SEGMENTOS = { '1': 'Prefeitura', '2': 'Saneamento', '3': 'Energia / gás', '4': 'Telecomunicações', '5': 'Órgão público', '6': 'Convênio', '7': 'Multa de trânsito', '9': 'Banco' };

export function linhaParaCodigo(input) {
  const l = only(input);
  if (l.length === 44) return l;
  if (l.length === 47) return l.slice(0, 4) + l.slice(32, 33) + l.slice(33, 47) + l.slice(4, 9) + l.slice(10, 20) + l.slice(21, 31);
  if (l.length === 48) return l.slice(0, 11) + l.slice(12, 23) + l.slice(24, 35) + l.slice(36, 47);
  return null;
}

export function dvBoleto(code43) { // código sem o DV (posição 5)
  let soma = 0, peso = 2;
  for (let i = code43.length - 1; i >= 0; i--) { soma += +code43[i] * peso; peso = peso === 9 ? 2 : peso + 1; }
  const r = 11 - (soma % 11);
  return r === 0 || r === 10 || r === 11 ? 1 : r;
}

function vencPorFator(fator, hoje) {
  if (!fator) return '';
  const add = (base, n) => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };
  const h = new Date(hoje + 'T12:00:00');
  const antigo = add(new Date(1997, 9, 7, 12), fator);              // base 07/10/1997
  const novo = add(new Date(2025, 1, 22, 12), fator - 1000);         // reinício em 22/02/2025
  return ymd(Math.abs(novo - h) < Math.abs(antigo - h) ? novo : antigo);
}

export function lerBoleto(input, hoje) {
  const c = linhaParaCodigo(input);
  if (!c || c.length !== 44) return null;
  if (c[0] === '8') {                                               // arrecadação: contas de consumo, tributos
    const ref = c[2], seg = c[1];
    const valor = ref === '6' || ref === '8' ? +c.slice(4, 15) / 100 : 0;
    let venc = '';
    const y = +c.slice(19, 23), m = +c.slice(23, 25), d = +c.slice(25, 27);
    if (y > 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const v = `${y}-${pad(m)}-${pad(d)}`, dif = Math.abs(new Date(v) - new Date(hoje)) / 864e5;
      if (dif < 400) venc = v;
    }
    return { tipo: 'arrecadacao', codigo: c, valor, venc, segmento: seg, origem: SEGMENTOS[seg] || 'Convênio', ok: true };
  }
  const ok = dvBoleto(c.slice(0, 4) + c.slice(5)) === +c[4];
  return {
    tipo: 'bancario', codigo: c, ok,
    banco: BANCOS[c.slice(0, 3)] || 'Banco ' + c.slice(0, 3),
    valor: +c.slice(9, 19) / 100,
    venc: vencPorFator(+c.slice(5, 9), hoje)
  };
}

export function categoriaDoBoleto(b, conta) {
  if (b.tipo !== 'arrecadacao') return conta === 'PJ' ? 'Fornecedores / mercadorias' : null;
  if (['2', '3', '4'].includes(b.segmento)) return conta === 'PJ' ? 'Água, luz e internet' : 'Moradia';
  if (b.segmento === '5' || b.segmento === '1') return conta === 'PJ' ? 'Impostos (DAS)' : 'Impostos e taxas';
  if (b.segmento === '7') return conta === 'PJ' ? 'Outras despesas' : 'Transporte';
  return null;
}
