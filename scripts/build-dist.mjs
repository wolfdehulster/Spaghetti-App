import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = [
  '_headers', 'index.html', 'members.html', 'ratings-overview.html',
  'styles.css', 'map.css', 'pwa.css', 'app.js', 'members.js', 'ratings-overview.js',
  'rating-comments.js', 'rating-navigation.js', 'rating-photos.js', 'profile-menu.js',
  'i18n.js', 'pwa.js', 'service-worker.js', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png',
];
const required = new Set([...assets, 'runtime-config.js']);
const routes = new Map([['/', 'index.html'], ['/members', 'members.html'], ['/ratings-overview', 'ratings-overview.html']]);

function check(directory) {
  const entries = readdirSync(directory, { withFileTypes: true });
  const files = new Set(entries.filter(entry => entry.isFile()).map(entry => entry.name));
  function requireFile(name) {
    if (!files.has(name)) throw new Error('Missing publication file: ' + name);
  }
  for (const name of required) requireFile(name);
  for (const entry of entries) {
    if (!required.has(entry.name)) throw new Error('Unexpected publication file: ' + entry.name);
  }

  const read = name => readFileSync(path.join(directory, name), 'utf8');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  // The current worker declares SHELL as a JSON array. Fail closed if that format changes.
  const shell = read('service-worker.js').match(/^const SHELL\s*=\s*(\[[^;]*?\])\s*;/m);
  if (!shell) throw new Error('Cannot verify service-worker.js SHELL');
  const origin = 'https://preview.invalid';
  for (const reference of [...manifest.icons.map(icon => icon.src), ...JSON.parse(shell[1])]) {
    const url = new URL(reference, origin);
    if (url.origin === origin) requireFile(routes.get(url.pathname) ?? decodeURIComponent(url.pathname.slice(1)));
  }
}

if (process.argv[2] === '--check') {
  check(process.argv[3] ?? path.join(root, 'dist'));
} else {
  const staging = mkdtempSync(path.join(root, '.dist-'));
  try {
    for (const name of assets) copyFileSync(path.join(root, name), path.join(staging, name));
    execFileSync(process.execPath, [path.join(root, 'build-config.js'), staging], { stdio: 'inherit' });
    check(staging);
    const output = path.join(root, 'dist');
    rmSync(output, { recursive: true, force: true });
    renameSync(staging, output);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
