// Monta a pasta www: copia o HTML, gera config.js e empacota o JavaScript com esbuild.
import { build } from 'esbuild';
import { mkdirSync, rmSync, copyFileSync, writeFileSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
copyFileSync('www-src/index.html', 'www/index.html');
const cfg = { botUrl: process.env.BOT_URL || 'https://caixa-bot.jorgejrlf.workers.dev', build: process.env.BUILD_NUMBER || '' };
writeFileSync('www/config.js', 'window.CAIXA_CONFIG=' + JSON.stringify(cfg) + ';\n');
await build({ entryPoints: ['src/app.js'], bundle: true, format: 'esm', target: ['safari15'], minify: true, outfile: 'www/app.js', logLevel: 'info' });
