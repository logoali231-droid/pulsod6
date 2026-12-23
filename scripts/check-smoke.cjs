/* Smoke test: sobe o preview do build e busca o HTML, os assets e o PWA. */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.join(__dirname, '..');
const viteBin = path.join(root, 'node_modules/vite/bin/vite.js');
const failures = [];
const check = (cond, msg) => (cond ? console.log('ok   ' + msg) : failures.push(msg));

async function main() {
  if (!fs.existsSync(path.join(root, 'dist/index.html'))) {
    throw new Error('dist/index.html não existe: rode o build antes');
  }
  if (!fs.existsSync(viteBin)) throw new Error('vite não está instalado');

  const port = 4179;
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let stderr = '';
  server.stderr.on('data', (d) => (stderr += String(d)));

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('preview não subiu a tempo: ' + stderr)), 15000);
      const onData = (d) => {
        if (/Local:/.test(String(d))) {
          clearTimeout(timer);
          server.stdout.off('data', onData);
          resolve();
        }
      };
      server.stdout.on('data', onData);
      server.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`preview encerrou (código ${code}): ${stderr}`));
      });
    });
    console.log('ok   preview subiu em ' + base);

    const indexRes = await fetch(base + '/');
    const html = await indexRes.text();
    check(indexRes.status === 200, 'GET / responde 200');
    check(/id="root"/.test(html), 'HTML tem o container #root');
    check(/<script[^>]+src="\.\/assets\/index-[^"]+\.js"/.test(html), 'HTML aponta para o bundle principal');

    const assets = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
    check(assets.length >= 2, `HTML referencia ${assets.length} asset(s)`);
    for (const rel of new Set(assets)) {
      const res = await fetch(`${base}/${rel}`);
      await res.text();
      check(res.status === 200, `GET ${rel} responde 200`);
    }

    for (const rel of ['manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png']) {
      const res = await fetch(`${base}/${rel}`);
      await res.text();
      check(res.status === 200, `GET ${rel} responde 200`);
    }

    const manifest = await (await fetch(base + '/manifest.webmanifest')).json();
    check(manifest.name && manifest.display === 'standalone', 'manifest servido pelo preview é válido');

    const sw = await (await fetch(base + '/sw.js')).text();
    check(/addEventListener\('fetch'/.test(sw), 'service worker servido pelo preview tem fetch handler');

    const mainJs = assets.find((a) => /\/index-.*\.js$/.test(a));
    if (mainJs) {
      const js = await (await fetch(`${base}/${mainJs}`)).text();
      check(/Pular para o conteúdo/.test(js), 'bundle traz a barra de pular para o conteúdo');
      check(/Criar módulo/.test(js), 'bundle traz o criador de módulos');
      check(/Conjuração/.test(js), 'bundle traz a conjuração');
    }
  } finally {
    server.kill('SIGTERM');
  }

  if (failures.length) {
    console.error('\ncheck-smoke: falhou');
    for (const f of failures) console.error(' - ' + f);
    process.exit(1);
  }
  console.log('\ncheck-smoke: todas as verificações passaram');
}

main().catch((err) => {
  console.error('check-smoke: erro — ' + (err && err.message ? err.message : String(err)));
  process.exit(1);
});
