// Interpreta frases em português como lançamentos financeiros.
// Usado pelo robô do Telegram e pela importação de extratos no app.

export const CATS = {
  PF: {
    R: ['Salário', 'Pró-labore', 'Distribuição de lucros', 'Renda extra', 'Rendimentos', 'Outras receitas'],
    P: ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Assinaturas', 'Cartão de crédito', 'Impostos e taxas', 'Outras despesas']
  },
  PJ: {
    R: ['Vendas', 'Serviços', 'Outras receitas'],
    P: ['Fornecedores / mercadorias', 'Impostos (DAS)', 'Folha e encargos', 'Pró-labore', 'Aluguel', 'Água, luz e internet', 'Contabilidade', 'Taxas e tarifas', 'Marketing', 'Manutenção', 'Veículos e combustível', 'Outras despesas']
  }
};

export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const REGRAS = {
  'PF:P': [
    [/\bfatura\b/, 'Cartão de crédito'],
    [/\b(mercado|supermercado|padaria|ifood|restaurante|lanche|almoco|jantar|comida|acougue|feira|hortifruti|sacolao|verdurao|quitanda|mercearia|lanchonete|cafeteria|cafe|marmita|hamburguer|sushi|delivery|pizza|bebidas?|cerveja)\b/, 'Alimentação'],
    [/\b(aluguel|condominio|luz|energia|cemig|agua|copasa|gas|internet|iptu|telefone|celular)\b/, 'Moradia'],
    [/\b(uber|99|gasolina|combustivel|onibus|metro|estacionamento|pedagio|carro|ipva|oficina|posto)\b/, 'Transporte'],
    [/\b(farmacia|remedio|medico|consulta|plano de saude|dentista|exame|hospital|academia)\b/, 'Saúde'],
    [/\b(escola|faculdade|curso|livro|mensalidade|material escolar)\b/, 'Educação'],
    [/\b(cinema|bar|show|viagem|passeio|lazer|hotel|ingresso)\b/, 'Lazer'],
    [/\b(netflix|spotify|assinatura|streaming|prime|disney|youtube|hbo|globoplay|icloud)\b/, 'Assinaturas'],
    [/\b(imposto|taxa|multa|darf|irpf|tarifa)\b/, 'Impostos e taxas']
  ],
  'PF:R': [
    [/\bsalario\b/, 'Salário'],
    [/\bpro-?\s?labore\b/, 'Pró-labore'],
    [/\b(lucro|lucros|distribuicao)\b/, 'Distribuição de lucros'],
    [/\b(freela|freelance|extra|bico)\b/, 'Renda extra'],
    [/\b(rendimento|rendimentos|juros|dividendo|dividendos|cdb|poupanca)\b/, 'Rendimentos']
  ],
  'PJ:P': [
    [/\b(das|simples nacional|simples)\b/, 'Impostos (DAS)'],
    [/\bpro-?\s?labore\b/, 'Pró-labore'],
    [/\b(fornecedor|fornecedores|mercadoria|mercadorias|estoque|compra|compras|nota fiscal)\b/, 'Fornecedores / mercadorias'],
    [/\b(salario|funcionario|funcionaria|folha|fgts|inss|ferias|13o)\b/, 'Folha e encargos'],
    [/\baluguel\b/, 'Aluguel'],
    [/\b(luz|energia|cemig|agua|copasa|internet|telefone)\b/, 'Água, luz e internet'],
    [/\b(contador|contabilidade|contabil)\b/, 'Contabilidade'],
    [/\b(taxa|taxas|tarifa|tarifas|maquininha|cielo|stone|pagseguro|getnet)\b/, 'Taxas e tarifas'],
    [/\b(anuncio|marketing|instagram|panfleto|propaganda|google ads)\b/, 'Marketing'],
    [/\b(gasolina|combustivel|etanol|alcool|diesel|posto|uber|99|frete|motoboy|estacionamento|pedagio|ipva|oficina|pneu|carro|moto|veiculo|caminhao)\b/, 'Veículos e combustível'],
    [/\b(conserto|manutencao|reparo|reforma)\b/, 'Manutenção'],
    [/\b(imposto|impostos|iss|icms)\b/, 'Impostos (DAS)']
  ],
  'PJ:R': [
    [/\b(servico|servicos|instalacao|projeto|consultoria|mao de obra)\b/, 'Serviços'],
    [/\b(venda|vendas|vendi)\b/, 'Vendas']
  ]
};

export function guessCat(text, conta, tipo) {
  const t = norm(text);
  for (const [re, cat] of REGRAS[conta + ':' + tipo] || []) if (re.test(t)) return cat;
  if (conta === 'PJ' && tipo === 'R') return 'Vendas';
  return tipo === 'R' ? 'Outras receitas' : 'Outras despesas';
}

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const validDate = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d; };


// ---- números por extenso (áudio transcrito): "cento e oitenta reais e cinquenta centavos" → "180,50"
const UNI = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };
const NW = Object.keys(UNI).join('|');
const SEQ = new RegExp(`\\b((?:${NW}|mil|milhao|milhoes)(?:\\s+(?:e\\s+)?(?:${NW}|mil|milhao|milhoes))*)\\b`, 'g');
function palavrasParaNumero(seq) {
  let total = 0, grupo = 0;
  for (const w of seq.split(/\s+/)) {
    if (w === 'e') continue;
    if (w === 'mil') { total += (grupo || 1) * 1000; grupo = 0; }
    else if (w === 'milhao' || w === 'milhoes') { total += (grupo || 1) * 1e6; grupo = 0; }
    else grupo += UNI[w] || 0;
  }
  return total + grupo;
}
// remove do texto original as palavras de número por extenso (para a descrição)
export function semExtenso(raw) {
  const tk = raw.split(/(\s+)/), isNum = w => { const n = norm(w).replace(/[.,!?]$/, ''); return n in UNI && n !== 'um' && n !== 'uma' || /^(mil|milhao|milhoes|centavos?)$/.test(n); };
  const keep = tk.map(() => true);
  for (let i = 0; i < tk.length; i += 2) if (isNum(tk[i])) keep[i] = false;
  for (let i = 0; i < tk.length; i += 2) if (norm(tk[i]) === 'e' && !keep[i - 2] && keep[i + 2] === false) keep[i] = false;
  for (let i = 0; i < tk.length; i += 2) if (norm(tk[i]) === 'e' && !keep[i - 2] && /^(reais|real)$/.test(norm(tk[i + 2] || ''))) keep[i] = false;
  return tk.filter((_, i) => keep[i] || (i % 2 === 1)).join('').replace(/\s+/g, ' ');
}
export function extensoParaDigitos(t) {
  // t já normalizado (minúsculas, sem acento)
  t = t.replace(SEQ, m => /^(um|uma|mil|milhao|milhoes)$/.test(m) ? m : String(palavrasParaNumero(m)));
  t = t.replace(/\b(\d+)\s*(?:reais|real)\s+e\s+(\d{1,2})\s*centavos?\b/g, (_, r, c) => `${r},${c.padStart(2, '0')} reais`);
  t = t.replace(/\b(\d{1,2})\s*centavos?\b/g, (_, c) => `0,${c.padStart(2, '0')} reais`);
  t = t.replace(/\b(\d+)\s+e\s+(\d{1,2})\s+(reais|real)\b/g, (_, r, c) => `${r},${c.padStart(2, '0')} reais`);
  return t;
}

export function parseNumBR(s) {
  s = String(s).trim();
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return parseFloat(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d+,\d+$/.test(s)) return parseFloat(s.replace(',', '.'));
  return parseFloat(s);
}

const PASSADO = /\b(paguei|pago|paga|gastei|comprei|recebi|recebido|entrou|vendi|faturei|ganhei|transferi|caiu|quitei)\b/;
const FUTURO = /\b(pagar|vence|vencimento|vai vencer|receber|a receber|boleto|conta de|devo|parcela)\b/;
const RECEITA = /\b(recebi|receber|recebido|recebimento|entrou|entrada|vendi|venda|vendas|faturei|ganhei|salario|caiu|deposito)\b/;

// ---- título do lançamento: o que foi comprado/recebido, sem valor, data, conta e palavras de comando
const FIM = '(?=$|[\\s,;:.!?)])';
const W = (alts) => new RegExp('(^|[\\s,;:.!?(])(?:' + alts + ')' + FIM, 'gi');
const CONTA_RE = W('(?:d[aoe]s?|n[ao]s?|pel[ao]|para|pra|como|conta)?\\s*(?:pessoa\\s+f[ií]sica|pessoa\\s+jur[ií]dica|f[ií]sica|jur[ií]dica|empresa|pessoal|particular|cnpj|cpf|pj|pf)');
const VERBO_RE = W('paguei|pagar|pago|paga|gastei|gasto|comprei|compra de|recebi|receber|recebido|entrou|vendi|faturei|ganhei|transferi|caiu|quitei|vence|vencimento|venceu|hoje|ontem|anteontem|amanhã|amanha|lançar|lança|lancar|lanca|registrar|anota|anotar|valor|no pix|via pix|pelo pix|pix|no cartão|no cartao|no crédito|no credito|no débito|no debito|em dinheiro|no dinheiro|no boleto');
const LIGA = '(?:de|do|da|dos|das|no|na|nos|nas|o|a|os|as|um|uma|com|em|pra|para|pro|referente|ref|e|dia|que|foi|com o|com a)';
export function titulo(raw, cat) {
  let d = semExtenso(String(raw || ''));
  d = d.replace(/r\$\s*/gi, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ')
    .replace(/\bdia\s+\d{1,2}\b/gi, ' ')
    .replace(/\d{1,3}(\.\d{3})+(,\d{1,2})?|\d+([.,]\d{1,2})?/g, ' ')
    .replace(W('mil|k|reais|real|contos?|pila|centavos?'), ' ')
    .replace(CONTA_RE, ' ')
    .replace(VERBO_RE, ' ')
    .replace(/[,;:.!?()"“”'´`]+/g, ' ')
    .replace(/\s[-–—]+\s/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const edge = new RegExp('^' + LIGA + '\\s+|\\s+' + LIGA + '$', 'i');
  for (let i = 0; i < 6 && edge.test(d); i++) d = d.replace(edge, '').trim();
  if (new RegExp('^' + LIGA + '$', 'i').test(d)) d = '';
  d = d.replace(/\b(\w+)\s+\1\b/gi, '$1');                       // palavra repetida
  if (d.length < 2) d = cat;
  // voz costuma vir "Tudo Com Maiúscula": deixa só a primeira letra maiúscula
  const ws = d.split(' ');
  if (ws.length > 1 && ws.every(w => /^[A-ZÀ-Ú]/.test(w))) d = d.toLowerCase();
  d = d.charAt(0).toUpperCase() + d.slice(1);
  return d.length > 60 ? d.slice(0, 60).trim() : d;
}

export function parse(text, { hoje, padrao = 'PF' } = {}) {
  const raw = String(text || '').trim();
  let t = extensoParaDigitos(norm(raw));
  const [hy, hm] = hoje.split('-').map(Number);

  // ---- data
  let data = null, m;
  if (/\banteontem\b/.test(t)) data = addD(hoje, -2);
  else if (/\bontem\b/.test(t)) data = addD(hoje, -1);
  else if (/\bamanha\b/.test(t)) data = addD(hoje, 1);
  else if (/\bhoje\b/.test(t)) data = hoje;
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    let y = m[3] ? +m[3] : hy; if (y < 100) y += 2000;
    if (validDate(y, +m[2], +m[1])) data = `${y}-${pad(+m[2])}-${pad(+m[1])}`;
    t = t.replace(m[0], ' ');
  } else if ((m = t.match(/\bdia\s+(\d{1,2})\b/))) {
    const d = +m[1];
    if (validDate(hy, hm, d)) data = `${hy}-${pad(hm)}-${pad(d)}`;
    t = t.replace(m[0], ' ');
  }

  // ---- valor
  const NUM = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(mil|k|reais|real|conto|contos|pila)\b)?/g;
  let valor = 0, best = null;
  for (const x of t.matchAll(NUM)) {
    const strong = !!(x[1] || x[3]);
    if (!best || (strong && !best.strong)) best = { x, strong };
    if (strong) break;
  }
  if (best) {
    const x = best.x;
    let num = x[2];
    if (/^\d+\.\d{1,2}$/.test(num)) num = num.replace('.', ',');
    valor = parseNumBR(num);
    if (x[4] === 'mil' || x[4] === 'k') valor *= 1000;
    valor = Math.round(valor * 100) / 100;
  }

  // ---- tipo, conta, status
  const tipo = RECEITA.test(t) ? 'R' : 'P';
  let conta = padrao;
  const pfExp = /\b(pessoa fisica|fisica|pf|cpf|pessoal|particular|minha casa)\b/.test(t);
  const pjExp = /\b(pessoa juridica|juridica|pj|cnpj|empresa|firma)\b/.test(t);
  if (pfExp && !pjExp) conta = 'PF';
  else if (pjExp) conta = 'PJ';
  else if (/\b(loja|negocio|fornecedor|fornecedores|cliente|clientes|vendas|faturei|faturamento|das|maquininha)\b/.test(t)) conta = 'PJ';
  let pago;
  if (PASSADO.test(t)) pago = true;
  else if (FUTURO.test(t)) pago = false;
  else pago = !data || data <= hoje;
  if (!data) data = hoje;
  if (data > hoje) pago = false;
  // "pagar dia 5" quando o dia 5 já passou → mês que vem
  if (!pago && data < hoje && m && /^dia/.test(m[0])) {
    const d = pd(data); d.setMonth(d.getMonth() + 1); data = ymd(d);
  }

  let forma = '';
  if (/\bpix\b/.test(t)) forma = 'Pix';
  else if (/\bboleto\b/.test(t)) forma = 'Boleto';
  else if (/\b(credito|cartao)\b/.test(t)) forma = 'Cartão de crédito';
  else if (/\bdebito\b/.test(t)) forma = 'Cartão de débito';
  else if (/\b(dinheiro|especie)\b/.test(t)) forma = 'Dinheiro';
  else if (/\b(transferencia|ted|doc)\b/.test(t)) forma = 'Transferência';

  const cat = guessCat(t, conta, tipo);

  const desc = titulo(raw, cat);

  return { tipo, conta, valor, venc: data, pago, dataPag: pago ? data : '', cat, desc, forma };
}
