// Kiem tra logic tu phat hien Render Disk trong backend/server.js
// Mo phong moi truong Render (Linux, duong dan POSIX).
// - Khong gan disk  -> phai dung duong dan env (va canh bao)
// - Da gan disk    -> phai TU DONG chuyen sang thu muc disk
import { readFileSync } from 'fs';
import path from 'path';

const src = readFileSync(path.resolve('..', 'backend', 'server.js'), 'utf8');

function extract(name) {
  const s = src.indexOf('function ' + name + '(');
  if (s < 0) throw new Error('khong tim thay ' + name);
  let depth = 0;
  const i = src.indexOf('{', s);
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') { depth--; if (depth === 0) return src.slice(s, j + 1); }
  }
  throw new Error('thieu ngoac ' + name);
}

const CODE = [
  extract('isInsideSource'),
  extract('isEphemeralRenderDir'),
  extract('findMountedDiskDir'),
  extract('resolveDataFile'),
].join('\n');

// Tao moi truong gia lap cho Render (Linux)
function makeRender(diskDirs, envFile) {
  const norm = (p) => String(p).replace(/\\/g, '/');
  const fakeFs = {
    existsSync: (p) => {
      p = norm(p);
      if (p.includes('/opt/render/project/src')) return true;   // source duoc clone lai
      return diskDirs.some((d) => p === d || p.startsWith(d + '/'));
    },
    readdirSync: (root) => {
      root = norm(root).replace(/\/$/, '');
      const out = [];
      for (const d of diskDirs) {
        if (!d.startsWith(root + '/')) continue;
        const rest = d.slice(root.length + 1);
        if (rest.includes('/')) continue;              // thu muc con -> bo qua
        out.push({ name: rest, isDirectory: () => true });
      }
      return out;
    },
    mkdirSync: () => {},
    writeFileSync: (p) => {
      if (!norm(p).includes('/.probe-')) throw new Error('read-only: ' + p);
    },
    unlinkSync: () => {},
  };
  const fakePath = {
    join: (...a) => a.join('/').replace(/\/+/g, '/'),
    dirname: (p) => norm(p).replace(/\/[^/]+$/, ''),
  };
  const proc = {
    env: { RENDER: 'true' },
    pid: 4242,
  };
  if (envFile) proc.env.DATA_FILE = envFile;
  const fn = new Function(
    'fs', 'path', 'process', '__dirname',
    CODE + '\nreturn resolveDataFile();'
  );
  return fn(fakeFs, fakePath, proc, '/app/backend');
}

const checks = [];
const ck = (name, cond, detail = '') => {
  checks.push({ name, ok: !!cond });
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${detail ? '  -- ' + detail : ''}`);
};

console.log('=== 1. Cloud hien tai: env tro vao source, CHUA gan disk ===');
{
  const r = makeRender(['/opt/render/project/src'], '/opt/render/project/src/data/parking.json');
  ck('dung duong dan env', r.file === '/opt/render/project/src/data/parking.json', r.file);
  ck('source = "render-source" (khong ben vung)', r.source === 'render-source', r.source);
}

console.log('\n=== 2. Da gan Render Disk, env VAN tro sai vao source ===');
{
  const r = makeRender(
    ['/opt/render/project/src', '/opt/render/parking-data'],
    '/opt/render/project/src/data/parking.json'
  );
  ck('TU DONG chuyen sang thu muc disk',
    r.file === '/opt/render/parking-data/parking.json', r.file);
  ck('source = "render-disk"', r.source === 'render-disk', r.source);
  ck('khong dung thu muc source', !r.file.includes('/project/src'));
}

console.log('\n=== 3. Da gan disk + env var DA tro dung ===');
{
  const r = makeRender(
    ['/opt/render/project/src', '/opt/render/parking-data'],
    '/opt/render/parking-data/parking.json'
  );
  ck('dung env var', r.file === '/opt/render/parking-data/parking.json', r.file);
  ck('source = "render-disk"', r.source === 'render-disk', r.source);
  ck('diskDir = thu muc chua file',
    r.diskDir === '/opt/render/parking-data', r.diskDir);
}

console.log('\n=== 4. Disk o duong dan khac (/mnt/data) ===');
{
  const r = makeRender(
    ['/opt/render/project/src', '/mnt/data'],
    '/opt/render/project/src/data/parking.json'
  );
  ck('quet duoc thu muc disk khac', r.file === '/mnt/data/parking.json', r.file);
  ck('source = "render-disk"', r.source === 'render-disk', r.source);
}

console.log('\n=== 5. Uu tien thu muc ten "parking-data" ===');
{
  const r = makeRender(
    ['/opt/render/project/src', '/opt/render/other-data', '/opt/render/parking-data'],
    '/opt/render/project/src/data/parking.json'
  );
  ck('uu tien parking-data', r.file === '/opt/render/parking-data/parking.json', r.file);
}

console.log('\n=== 6. Tho muc ghi duoc (khong phai disk) bi bo qua neu co disk tot hon ===');
{
  const r = makeRender(
    ['/opt/render/project/src', '/opt/render/some-other'],
    '/opt/render/project/src/data/parking.json'
  );
  ck('van chuyen sang thu muc ghi duoc', r.source === 'render-disk', r.source);
}

console.log('\n=== 6. Tho muc HE THONG cua Render (.cache) phai bi BO QUA ===');
{
  // /opt/render/.cache la cache build -> BI XOA moi lan deploy
  const r = makeRender(
    ['/opt/render/project/src', '/opt/render/.cache'],
    '/opt/render/project/src/data/parking.json'
  );
  ck('KHONG dung .cache (khong ben vung)',
    r.file !== '/opt/render/.cache/parking.json', r.file);
  ck('khong gan disk -> van dung env', r.source === 'render-source', r.source);
}

console.log('\n=== 7. .cache + parking-data => chon parking-data ===');
{
  const r = makeRender(
    ['/opt/render/project/src', '/opt/render/.cache', '/opt/render/parking-data'],
    '/opt/render/project/src/data/parking.json'
  );
  ck('chon parking-data chu khong phai .cache',
    r.file === '/opt/render/parking-data/parking.json', r.file);
  ck('source = "render-disk"', r.source === 'render-disk', r.source);
}

const fail = checks.filter((c) => !c.ok);
console.log(`\n=== KET QUA: ${checks.length - fail.length}/${checks.length} PASS ===`);
fail.forEach((f) => console.log('  FAIL: ' + f.name));
process.exit(fail.length ? 1 : 0);
