/* Körs inför varje publicering: node tools/release.mjs
   Räknar fram en version ur filernas innehåll och skriver in den i sw.js, så att alla får veta att en ny version finns. */
import {execSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';

const list = dir =>
  readdirSync(dir)
    .sort()
    .map(f => dir + '/' + f);
const files = ['index.html', 'manifest.webmanifest', 'icon.svg', 'css/app.css', ...list('js'), ...list('icons')];
const hash = createHash('sha256');
files.forEach(f => hash.update(f).update(readFileSync(f)));
const app = readFileSync('js/core.js', 'utf8').match(/PL\.VERSION = '([^']+)'/)[1],
  version = app + '-' + hash.digest('hex').slice(0, 8);
const missing = [...readFileSync('index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !files.includes(f));
if (missing.length) throw new Error('Saknas: ' + missing);
const quoted = ['./', ...files].map(f => "'" + f + "'").join(', ');
writeFileSync(
  'sw.js',
  readFileSync('sw.js', 'utf8')
    .replace(/const VERSION = '[^']*'/, "const VERSION = '" + version + "'")
    .replace(/const FILES = \[[^\]]*\]/, 'const FILES = [' + quoted + ']')
);
execSync('npx prettier --write sw.js', {stdio: 'ignore'});
console.log('sw.js:', version, files.length + ' filer');
