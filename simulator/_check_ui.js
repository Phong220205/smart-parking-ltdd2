// Kiem tra logic CSS responsive sidebar bang cach phan tich cascade order.
// Khong can trinh duyet: xac nhan cac rule theo thu tu uu tien dung.
import fs from 'fs';
import path from 'path';

const root = path.resolve('..');
const css = fs.readFileSync(path.join(root, 'backend', 'public', 'theme.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'backend', 'public', 'index.html'), 'utf8');

// 1) Tim media query 1024px va noi dung ben trong
const i1024 = css.indexOf('@media(max-width:1024px)');
const i900 = css.indexOf('@media(max-width:900px)');
const block1024 = css.slice(i1024, i900 > 0 ? i900 : css.length);

const checks = [];
const ck = (name, cond, detail = '') => {
  checks.push({ name, ok: !!cond, detail });
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${detail ? '  -- ' + detail : ''}`);
};

console.log('=== @media(max-width:1024px) — sidebar overlay ===');
ck('shell dung 1 cot (khong con sidebar lam cot)',
  /grid-template-columns:minmax\(0,1fr\)/.test(block1024));
ck('sidebar FIXED (overlay) khong phai sticky',
  /position:fixed/.test(block1024));
ck('sidebar mac dinh AN (translateX -100%)',
  /transform:translateX\(-100%\)/.test(block1024));
ck('sidebar mo ra khi co class rail-open',
  /\.shell\.rail-open \.rail\{transform:translateX\(0\)\}/.test(block1024));
ck('CHU duoc reset hien lai (khong an)',
  /\.rail \.brand-txt[^}]*opacity:1/.test(block1024) &&
  /\.rail \.nav-item span[^}]*opacity:1/.test(block1024));
ck('nut burger duoc bat len',
  /\.rail-burger\{display:grid\}/.test(block1024));
ck('lop phu (scrim) de dong sidebar',
  /\.shell\.rail-open \.rail-scrim\{opacity:1/.test(block1024));
ck('nut collapse van hien tren mobile',
  /\.rail-collapse\{display:grid\}/.test(block1024));

console.log('\n=== Rule thu gon (desktop) ===');
const desktop = css.slice(0, i1024);
ck('icon LUON hien khi thu gon (chi an chu, KHONG an icon)',
  /\.is-collapsed \.nav-item > span:not\(\.nav-ico\):not\(\.rail-badge\)\{opacity:0/.test(desktop));
ck('khong con rule an tat ca span',
  !/\.is-collapsed \.nav-item span\{/.test(desktop));
ck('nut mo menu co tooltip',
  /\.is-collapsed \.rail-collapse::after\{[\s\S]*content:"Mở menu"/.test(desktop));
ck('nut mo menu NOI BAT khi thu gon',
  /\.is-collapsed \.rail-collapse\{[\s\S]*background:var\(--accent-soft\)/.test(desktop));
ck('tooltip nav item co data-tip',
  /\.nav-item::after\{[\s\S]*content:attr\(data-tip\)/.test(desktop));
ck('overflow visible cho tooltip khong bi cat',
  /\.is-collapsed \.rail\{overflow-x:visible\}/.test(desktop));

console.log('\n=== HTML ===');
const tips = [...html.matchAll(/data-tab="([a-z]+)" data-tip="([^"]+)"/g)];
ck('tat ca 5 nav item co data-tip', tips.length === 5, tips.map((t) => t[1]).join(', '));
ck('nut burger ton tai', /id="railBurger"/.test(html));
ck('lop phu rail-scrim ton tai', /id="railScrim"/.test(html));
ck('the trang thai luu tru ton tai', /id="storageBox"/.test(html));
ck('co ham loadStorage', /async function loadStorage\(\)/.test(html));
ck('tab Cau hinh goi loadStorage', /if\(name==='settings'\) loadStorage\(\)/.test(html));

console.log('\n=== Backend ===');
const srv = fs.readFileSync(path.join(root, 'backend', 'server.js'), 'utf8');
ck('co ham detectPersistentStorage', /function detectPersistentStorage\(\)/.test(srv));
ck('health/deep tra storage.persistent',
  /storage:\s*\{[\s\S]*persistent:\s*STORAGE\.persistent/.test(srv));
ck('canh bao khi khong gan Render Disk',
  /CẢNH BÁO: DU LIEU SE BI MAT KHI RESTART/.test(srv));

console.log('\n=== render.yaml ===');
const ry = fs.readFileSync(path.join(root, 'render.yaml'), 'utf8');
ck('DATA_FILE tro sang Render Disk',
  /value:\s*\/opt\/render\/parking-data\/parking\.json/.test(ry));
ck('co khoi disk trong render.yaml',
  /disk:\s*\n\s*name:\s*parking-data[\s\S]*mountPath:\s*\/opt\/render\/parking-data[\s\S]*sizeGB:\s*1/.test(ry));
ck('khong con tro vao thu muc source (bi xoa khi deploy)',
  !/value:\s*\/opt\/render\/project\/src\/data/.test(ry));

const fail = checks.filter((c) => !c.ok);
console.log(`\n=== KET QUA: ${checks.length - fail.length}/${checks.length} PASS ===`);
if (fail.length) {
  console.log('FAIL:');
  fail.forEach((f) => console.log('  - ' + f.name));
}
process.exit(fail.length ? 1 : 0);
