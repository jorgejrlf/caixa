// Recursos nativos do iPhone/Android via Capacitor. No navegador cai para native-web.js.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';
import { jsPDF } from 'jspdf';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import * as web from './native-web.js';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform();

/* ---------- banco SQLite ---------- */
const sqlite = new SQLiteConnection(CapacitorSQLite);
let conn = null;
const SCHEMA = `
CREATE TABLE IF NOT EXISTS lanc (id TEXT PRIMARY KEY NOT NULL, venc TEXT, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS lanc_venc ON lanc(venc);
CREATE TABLE IF NOT EXISTS cfg (k TEXT PRIMARY KEY NOT NULL, v TEXT);
CREATE TABLE IF NOT EXISTS anexo (id TEXT PRIMARY KEY NOT NULL, b64 TEXT NOT NULL);`;

const sqliteDb = {
  async init() {
    await sqlite.checkConnectionsConsistency().catch(() => {});
    const exists = (await sqlite.isConnection('caixa', false)).result;
    conn = exists ? await sqlite.retrieveConnection('caixa', false) : await sqlite.createConnection('caixa', false, 'no-encryption', 1, false);
    await conn.open();
    await conn.execute(SCHEMA);
  },
  async all() { const r = await conn.query('SELECT json FROM lanc'); return (r.values || []).map(v => JSON.parse(v.json)); },
  async put(arr) {
    if (!arr.length) return;
    await conn.executeSet(arr.map(e => ({ statement: 'INSERT OR REPLACE INTO lanc (id, venc, json) VALUES (?, ?, ?)', values: [e.id, e.venc, JSON.stringify(e)] })), true);
  },
  async del(ids) {
    if (!ids.length) return;
    await conn.executeSet(ids.flatMap(id => [
      { statement: 'DELETE FROM lanc WHERE id = ?', values: [id] },
      { statement: 'DELETE FROM anexo WHERE id = ?', values: [id] }
    ]), true);
  },
  async getCfg() { const r = await conn.query("SELECT v FROM cfg WHERE k = 'cfg'"); return r.values && r.values[0] ? JSON.parse(r.values[0].v) : {}; },
  async setCfg(c) { await conn.run("INSERT OR REPLACE INTO cfg (k, v) VALUES ('cfg', ?)", [JSON.stringify(c)]); },
  async getAnexo(id) { const r = await conn.query('SELECT b64 FROM anexo WHERE id = ?', [id]); return r.values && r.values[0] ? r.values[0].b64 : null; },
  async putAnexo(id, b64) { await conn.run('INSERT OR REPLACE INTO anexo (id, b64) VALUES (?, ?)', [id, b64]); },
  async delAnexo(id) { await conn.run('DELETE FROM anexo WHERE id = ?', [id]); },
  async wipe() { await conn.execute('DELETE FROM lanc; DELETE FROM anexo;'); }
};
export const db = isNative ? sqliteDb : web.db;

/* ---------- Face ID ---------- */
export const lock = isNative ? {
  async available() { try { const r = await BiometricAuth.checkBiometry(); return !!(r.isAvailable || r.deviceIsSecure); } catch (e) { return false; } },
  // nome da biometria cadastrada no aparelho: Face ID, Touch ID, digital…
  async tipo() {
    try {
      const r = await BiometricAuth.checkBiometry();
      const ts = [r.biometryType, ...(r.biometryTypes || [])];
      if (!r.isAvailable) return r.deviceIsSecure ? 'código do celular' : '';
      if (ts.includes(2)) return 'Face ID';
      if (ts.includes(1)) return 'Touch ID';
      if (ts.includes(3)) return 'digital';
      if (ts.includes(4)) return 'reconhecimento facial';
      if (ts.includes(5)) return 'íris';
      return 'biometria';
    } catch (e) { return ''; }
  },
  async auth(reason) {
    try {
      await BiometricAuth.authenticate({ reason, cancelTitle: 'Cancelar', allowDeviceCredential: true, iosFallbackTitle: 'Usar código', androidTitle: 'Fluxora', androidSubtitle: reason, androidConfirmationRequired: false });
      return true;
    } catch (e) {
      const code = String((e && (e.code || e.message)) || 'erro');
      return /cancel/i.test(code) ? { erro: null } : { erro: code };
    }
  }
} : web.lock;

/* ---------- avisos de vencimento ---------- */
export const notify = isNative ? {
  async perm() {
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    return p.display === 'granted';
  },
  async reschedule(list) {
    const pend = await LocalNotifications.getPending();
    if (pend.notifications.length) await LocalNotifications.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (list.length) await LocalNotifications.schedule({ notifications: list.map(n => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) });
  }
} : web.notify;

/* ---------- leitor de código de barras ---------- */
export async function scan() {
  if (!isNative) return null;
  const { camera } = await BarcodeScanner.requestPermissions();
  if (camera !== 'granted' && camera !== 'limited') throw new Error('Permita o uso da câmera nos ajustes do celular');
  if (platform === 'android') {
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) { await BarcodeScanner.installGoogleBarcodeScannerModule(); throw new Error('Baixando o leitor de código de barras do Google. Tente de novo em alguns segundos.'); }
  }
  const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.Itf] });
  return barcodes && barcodes[0] ? barcodes[0].rawValue : null;
}

/* ---------- arquivos: salvar e compartilhar ---------- */
export async function shareFile(name, data, mime, isB64) {
  if (!isNative) return web.shareFile(name, data, mime, isB64);
  const r = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, ...(isB64 ? {} : { encoding: Encoding.UTF8 }) });
  try { await Share.share({ title: name, files: [r.uri] }); return true; }
  catch (e) { return !/cancel/i.test(String(e && e.message)); }
}

/* ---------- voz (reconhecimento do próprio celular) ---------- */
export const voice = isNative ? {
  async available() { try { return (await SpeechRecognition.available()).available; } catch (e) { return false; } },
  async perm() {
    let p = await SpeechRecognition.checkPermissions();
    if (p.speechRecognition !== 'granted') p = await SpeechRecognition.requestPermissions();
    return p.speechRecognition === 'granted';
  },
  async start(onPartial, onEnd) {
    await SpeechRecognition.removeAllListeners().catch(() => {});
    if (platform === 'android') {
      // Android: janela de voz do sistema; encerra sozinha no silêncio e devolve a frase completa
      const r = await SpeechRecognition.start({ language: 'pt-BR', maxResults: 1, partialResults: false, popup: true, prompt: 'Fale o lançamento' });
      const t = (r && r.matches && r.matches[0]) || '';
      if (t) onPartial(t);
      onEnd(true);
      return;
    }
    await SpeechRecognition.addListener('partialResults', d => { if (d && d.matches && d.matches[0]) onPartial(d.matches[0]); });
    await SpeechRecognition.addListener('listeningState', d => { if (d && d.status === 'stopped') onEnd(); });
    await SpeechRecognition.start({ language: 'pt-BR', maxResults: 1, partialResults: true, popup: false });
  },
  async stop() {
    const ate = ms => new Promise(r => setTimeout(r, ms));
    try { await Promise.race([SpeechRecognition.stop(), ate(800)]); } catch (e) {}
    try { await Promise.race([SpeechRecognition.removeAllListeners(), ate(800)]); } catch (e) {}
  }
} : web.voice;

export async function newPdf() { return new jsPDF({ unit: 'mm', format: 'a4' }); }

export function onResume(cb) { if (isNative) App.addListener('appStateChange', s => { if (s.isActive) cb(); }); else web.onResume(cb); }
export function onPause(cb) { if (isNative) App.addListener('appStateChange', s => { if (!s.isActive) cb(); }); else web.onPause(cb); }

// Botão "voltar" do Android: o app decide o que fazer (fechar janela, voltar de aba ou sair).
export function onBack(cb) { if (platform === 'android') App.addListener('backButton', cb); }
export function exitApp() {
  if (!isNative) return;
  App.exitApp().catch(() => {});
  // se o sistema não fechar (alguns Android), manda o app para segundo plano
  if (platform === 'android') setTimeout(() => App.minimizeApp().catch(() => {}), 400);
}
