// 使える家具・つまみ・部位の一覧を出す。node tools/list.mjs [種類をカンマ区切り]
import { build } from 'esbuild'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import fs from 'fs'; import os from 'os';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), tmp = path.join(os.tmpdir(), `moyo-l${process.pid}.mjs`);
await build({ stdin: { contents: `export { DEFS } from './kit.js'; import './items/all.js';`, resolveDir: root + '/src' }, bundle: true, format: 'esm', platform: 'node', outfile: tmp, logLevel: 'error' });
const { DEFS } = await import(pathToFileURL(tmp)); fs.unlinkSync(tmp); const only = (process.argv[2] || '').split(',').filter(Boolean);
for (const d of Object.values(DEFS)) { if (only.length && !only.includes(d.id)) continue; console.log(`${d.id} ${d.name} [${d.cat}/${d.place || 'floor'}${d.surface ? '/台' : ''}] ` + Object.entries(d.params || {}).map(([k, s]) => k + (s.t === 'num' ? `:${s.a}..${s.b}` : '=' + Object.keys(s.o).join('|'))).join(' ') + ' ◇ ' + Object.entries(d.slots).map(([k, s]) => k + ':' + (s.label || '')).join(' ')); }
