// Implementação para navegador (testes e uso sem o app nativo): guarda tudo no localStorage.
export const isNative = false;
export const platform = 'web';
const LS = 'caixa-native-v1';
let mem = { lanc: {}, cfg: {}, anexo: {} };
const load = () => { try { const d = JSON.parse(localStorage.getItem(LS)); if (d) mem = { lanc: {}, cfg: {}, anexo: {}, ...d }; } catch (e) {} };
const save = () => { try { localStorage.setItem(LS, JSON.stringify(mem)); } catch (e) { throw new Error('Sem espaço para salvar'); } };

export const db = {
  async init() { load(); },
  async all() { return Object.values(mem.lanc); },
  async put(arr) { for (const e of arr) mem.lanc[e.id] = e; save(); },
  async del(ids) { for (const i of ids) { delete mem.lanc[i]; delete mem.anexo[i]; } save(); },
  async getCfg() { return { ...mem.cfg }; },
  async setCfg(c) { mem.cfg = { ...c }; save(); },
  async getAnexo(id) { return mem.anexo[id] || null; },
  async putAnexo(id, b64) { mem.anexo[id] = b64; save(); },
  async delAnexo(id) { delete mem.anexo[id]; save(); },
  async wipe() { mem = { lanc: {}, cfg: mem.cfg, anexo: {} }; save(); }
};
export const lock = { async available() { return false; }, async auth() { return true; } };
export const notify = { async perm() { return false; }, async reschedule() {} };
export async function scan() { return null; }
export async function shareFile(name, data, mime, isB64) {
  const bytes = isB64 ? Uint8Array.from(atob(data), c => c.charCodeAt(0)) : data;
  const blob = new Blob([bytes], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return true;
}
export async function newPdf() { return window.jspdf ? new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }) : null; }
export function onResume(cb) { document.addEventListener('visibilitychange', () => { if (!document.hidden) cb(); }); }
export function onPause(cb) { document.addEventListener('visibilitychange', () => { if (document.hidden) cb(); }); }
export function onBack() {}
export function exitApp() {}
