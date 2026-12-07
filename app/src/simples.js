// Tabelas do Simples Nacional (LC 123/2006, anexos atualizados pela LC 155/2016).
// [limite da faixa (RBT12), alíquota nominal, parcela a deduzir]
export const ANEXOS = {
  anexo1: { nome: 'Anexo I · Comércio', f: [[180e3, .04, 0], [360e3, .073, 5940], [720e3, .095, 13860], [1.8e6, .107, 22500], [3.6e6, .143, 87300], [4.8e6, .19, 378000]] },
  anexo2: { nome: 'Anexo II · Indústria', f: [[180e3, .045, 0], [360e3, .078, 5940], [720e3, .10, 13860], [1.8e6, .112, 22500], [3.6e6, .147, 85500], [4.8e6, .30, 720000]] },
  anexo3: { nome: 'Anexo III · Serviços', f: [[180e3, .06, 0], [360e3, .112, 9360], [720e3, .135, 17640], [1.8e6, .16, 35640], [3.6e6, .21, 125640], [4.8e6, .33, 648000]] },
  anexo4: { nome: 'Anexo IV · Serviços (obras, limpeza, vigilância)', f: [[180e3, .045, 0], [360e3, .09, 8100], [720e3, .102, 12420], [1.8e6, .14, 39780], [3.6e6, .22, 183780], [4.8e6, .33, 828000]] },
  anexo5: { nome: 'Anexo V · Serviços (técnicos e intelectuais)', f: [[180e3, .155, 0], [360e3, .18, 4500], [720e3, .195, 9900], [1.8e6, .205, 17100], [3.6e6, .23, 62100], [4.8e6, .305, 540000]] }
};

export function aliquota(anexo, rbt12) {
  const t = ANEXOS[anexo];
  if (!t || !(rbt12 > 0)) return null;
  const i = t.f.findIndex(x => rbt12 <= x[0]);
  const [lim, nom, pd] = t.f[i < 0 ? t.f.length - 1 : i];
  const efetiva = rbt12 <= 180e3 ? nom : (rbt12 * nom - pd) / rbt12;
  return { faixa: (i < 0 ? t.f.length : i + 1), nominal: nom, deduzir: pd, efetiva, acimaLimite: i < 0, limite: lim };
}
