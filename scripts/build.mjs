// Erzeugt src/app/generated/assets.js und dist/index.html (eine einzige Datei).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const read = (path) => readFileSync(path, 'utf8');
const { version } = JSON.parse(read('package.json'));
const asset = (path) => read(path).replaceAll('__VERSION__', version);
const literal = (text) => JSON.stringify(text).replaceAll('</', '<\\/');

mkdirSync('src/app/generated', { recursive: true });
writeFileSync(
  'src/app/generated/assets.js',
  [
    '// Vom Build erzeugt, nicht bearbeiten.',
    `export const ASSET_VERSION = ${literal(version)};`,
    `export const HOOK_SCRIPT = ${literal(asset('hooks/agent-awake'))};`,
    `export const OPENCODE_PLUGIN = ${literal(asset('integrations/opencode/agent-awake.js'))};`,
    '',
  ].join('\n'),
);

const bundle = await esbuild.build({
  entryPoints: ['src/app/main.js'],
  bundle: true,
  format: 'esm',
  charset: 'utf8',
  minify: false,
  write: false,
});

// Ersetzung per Funktion, damit "$" im Code nicht als Muster gilt.
const html = read('src/app/index.html')
  .replace('/*APP_STYLE*/', () => read('src/app/styles.css'))
  .replace('/*APP_SCRIPT*/', () => bundle.outputFiles[0].text);

mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
