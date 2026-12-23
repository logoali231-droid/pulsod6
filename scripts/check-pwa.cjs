/* Verificação estática do PWA e do offline (sem navegador). */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const failures = [];
const ok = (msg) => console.log('ok   ' + msg);
const check = (cond, msg) => (cond ? ok(msg) : failures.push(msg));

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

// Manifest
let manifest = null;
try {
  manifest = JSON.parse(read('public/manifest.webmanifest'));
  ok('manifest.webmanifest é JSON válido');
} catch (e) {
  failures.push('manifest.webmanifest inválido: ' + e.message);
}
if (manifest) {
  check(manifest.name && manifest.short_name, 'manifest tem name e short_name');
  check(manifest.start_url && manifest.scope && manifest.display === 'standalone', 'manifest tem start_url, scope e display standalone');
  check(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'manifest tem ícones');
  const faltando = (manifest.icons || []).map((i) => i.src.replace(/^\.\//, '')).filter((src) => !exists('public/' + src));
  check(faltando.length === 0, `todos os ícones do manifest existem${faltando.length ? ' (faltam: ' + faltando.join(', ') + ')' : ''}`);
  check((manifest.icons || []).some((i) => String(i.purpose || '').includes('maskable')), 'manifest tem ícone maskable');
}

// index.html
const html = read('index.html');
check(/rel="manifest"/.test(html), 'index.html liga o manifest');
check(/viewport-fit=cover/.test(html), 'index.html usa viewport-fit=cover');
check(/theme-color/.test(html), 'index.html define theme-color');
check(/apple-touch-icon/.test(html), 'index.html define apple-touch-icon');

// Service worker
const sw = read('public/sw.js');
check(/addEventListener\('install'/.test(sw), 'service worker tem evento install');
check(/addEventListener\('activate'/.test(sw), 'service worker tem evento activate');
check(/addEventListener\('fetch'/.test(sw), 'service worker tem evento fetch');
check(/caches\.match\(req\)/.test(sw), 'service worker responde do cache sem rede');
check(/req\.mode === 'navigate'/.test(sw), 'service worker tem fallback de navegação offline');
check(/SHELL\s*=/.test(sw) && /index\.html/.test(sw), 'service worker pré-cacheia o shell');
check(/MAX_ENTRIES/.test(sw), 'service worker limita o cache');

// Registro
const main = read('src/main.tsx');
check(/serviceWorker\.register/.test(main), 'main.tsx registra o service worker');

// Build de produção (se existir)
const distIndex = path.join(root, 'dist/index.html');
if (fs.existsSync(distIndex)) {
  const distHtml = fs.readFileSync(distIndex, 'utf8');
  check(/assets\/index-/.test(distHtml), 'dist/index.html aponta para os arquivos com hash');
  const assets = fs.readdirSync(path.join(root, 'dist/assets'));
  check(assets.some((f) => f.endsWith('.js')), 'dist tem bundle JS');
  check(assets.some((f) => f.endsWith('.css')), 'dist tem bundle CSS');
  check(fs.existsSync(path.join(root, 'dist/sw.js')), 'dist/sw.js foi copiado');
  check(fs.existsSync(path.join(root, 'dist/manifest.webmanifest')), 'dist/manifest.webmanifest foi copiado');
  const jsFiles = assets.filter((f) => f.endsWith('.js'));
  const chunks = jsFiles.filter((f) => f !== jsFiles.sort((a, b) => fs.statSync(path.join(root, 'dist/assets', b)).size - fs.statSync(path.join(root, 'dist/assets', a)).size)[0]);
  check(chunks.length >= 2, `build tem code splitting (${jsFiles.length} arquivos JS)`);
  const biggest = jsFiles
    .map((f) => ({ f, size: fs.statSync(path.join(root, 'dist/assets', f)).size }))
    .sort((a, b) => b.size - a.size)[0];
  if (biggest) console.log(`info maior chunk: ${biggest.f} (${(biggest.size / 1024).toFixed(1)} kB)`);
} else {
  console.log('info dist/ não encontrado: rode o build antes para checar os arquivos gerados');
}

if (failures.length) {
  console.error('\ncheck-pwa: falhou');
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
console.log('\ncheck-pwa: todas as verificações passaram');
