// Runs after `expo export`: writes dist/service-worker.js with the list of files the app needs offline.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(import.meta.dirname, '../../dist');
const all = fs.readdirSync(dist, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dist, path.join(e.parentPath, e.name)));
const digest = (files) => {
  const h = createHash('sha256');
  for (const f of files) h.update(f).update(fs.readFileSync(path.join(dist, f)));
  return h.digest('hex').slice(0, 12);
};

const engine = all.filter((f) => f.startsWith('recogniser/') && !/model-/.test(f)).sort();
const files = all
  .filter((f) => !f.startsWith('recogniser/') && !/^(index\.html|404\.html|service-worker\.js|metadata\.json|sample\.html|sample.*\.js|\..*)$/.test(f) && !/@[234]x\.png$|\.map$/.test(f))
  .sort();
if (!files.some((f) => f.endsWith('.js')) || !fs.existsSync(path.join(dist, 'index.html'))) throw new Error('Build the website first: npm run build:web');

// Relative addresses break on inner pages such as /meal/3.
const base = process.env.EXPO_BASE_URL ?? '';
const index = path.join(dist, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/href="(manifest\.json|apple-touch-icon\.png)"/g, `href="${base}/$1"`));

const js = fs
  .readFileSync(path.join(import.meta.dirname, 'service-worker.js'), 'utf8')
  .replace('/*FILES*/ []', JSON.stringify(files))
  .replace("/*VERSION*/ 'dev'", `'${digest(['index.html', ...files])}'`)
  .replace("/*ENGINE*/ 'dev'", `'${digest(engine)}'`);
fs.writeFileSync(path.join(dist, 'service-worker.js'), js);
const size = files.reduce((s, f) => s + fs.statSync(path.join(dist, f)).size, 0);
console.log(`Offline: ${files.length} files, ${(size / 1e6).toFixed(1)} MB before compression`);
