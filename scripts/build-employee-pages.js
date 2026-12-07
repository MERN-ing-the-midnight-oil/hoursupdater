import { build } from 'esbuild';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDir = path.join(root, 'employee-tracker', 'web');
const docsDir = path.join(root, 'docs');

await fs.mkdir(docsDir, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: [path.join(webDir, 'historyPage.js')],
  outfile: path.join(docsDir, 'app.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2020'],
  legalComments: 'none',
});

const staticAssets = [
  'index.html',
  'styles.css',
  'share-qr.svg',
  'clock-hours-guide.html',
  'favicon.ico',
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'site.webmanifest',
  'sw.js',
  'hallway-config.json',
];

for (const name of staticAssets) {
  await fs.copyFile(path.join(webDir, name), path.join(docsDir, name));
}

// The published script is cached for ten minutes. A new query forces the
// corrected contract-hours math to load instead of a stale app.js.
const appBytes = await fs.readFile(path.join(docsDir, 'app.js'));
const appVersion = crypto.createHash('sha256').update(appBytes).digest('hex').slice(0, 12);
const indexPath = path.join(docsDir, 'index.html');
const indexHtml = await fs.readFile(indexPath, 'utf8');
await fs.writeFile(indexPath, indexHtml.replaceAll('./app.js', `./app.js?v=${appVersion}`));

await fs.writeFile(path.join(docsDir, '.nojekyll'), '');

const envPath = path.join(root, '.env');
let envText = '';
try {
  envText = await fs.readFile(envPath, 'utf8');
} catch {
  envText = '';
}
const envValue = (name) => {
  const match = envText.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return match?.[1]?.trim() ?? '';
};
const url = envValue('SUPABASE_URL');
const anonKey = envValue('SUPABASE_ANON_KEY');
await fs.writeFile(
  path.join(docsDir, 'supabase-config.json'),
  `${JSON.stringify(url && anonKey ? { url, anonKey } : { enabled: false })}\n`
);

const hallwayPublicKey = envValue('HALLWAY_VAPID_PUBLIC_KEY');
if (hallwayPublicKey) {
  await fs.writeFile(
    path.join(docsDir, 'hallway-config.json'),
    `${JSON.stringify({ publicKey: hallwayPublicKey })}\n`
  );
}

console.log(`Wrote GitHub Pages site to ${docsDir}`);
