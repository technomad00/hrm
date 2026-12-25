// Quét các màn chính ở 375px: chụp ảnh + kiểm tra HTTP 200, không lỗi JS console,
// trang có nội dung chính (không trắng), không tràn ngang.
// Dùng: PLAYWRIGHT_PATH=<đường dẫn playwright> BASE_URL=http://localhost:8080 \
//   ADMIN_EMAIL=.. ADMIN_PASSWORD=.. MANAGER_PASSWORD=.. EMPLOYEE_PASSWORD=.. \
//   node scripts/screenshot-375.mjs [thư-mục-ảnh]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8080';
const OUT = process.argv[2] || 'docs/screenshots-375px';
const WIDTH = Number(process.env.VIEWPORT_WIDTH || 375);
const PREFIX = WIDTH === 375 ? 'm' : 'd';
mkdirSync(OUT, { recursive: true });

const USERS = [
  ['admin', process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD],
  ['mgr', 'nv003@congty.vn', process.env.MANAGER_PASSWORD],
  ['emp', 'nv005@congty.vn', process.env.EMPLOYEE_PASSWORD],
];
const PAGES = ['/me', '/employees', '/leave', '/leave/approvals', '/assets', '/accounts', '/org'];

const browser = await chromium.launch();
const failures = [];
for (const [role, email, password] of USERS) {
  if (!email || !password) continue;
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  await page.goto(`${BASE}/login`);
  await page.fill('input[type=email], input[name=email]', email);
  await page.fill('input[type=password]', password);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  const paths = [...PAGES];
  // trang chi tiết tài sản: lấy tài sản đầu tiên (chỉ Admin/HR xem danh sách)
  if (role === 'admin') {
    await page.goto(`${BASE}/assets`);
    await page.waitForLoadState('networkidle');
    const hrefs = await page
      .locator('a[href^="/assets/"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    const href = hrefs.find((h) => /^\/assets\/[0-9a-f-]{36}$/.test(h));
    if (href) paths.push(href);
    else failures.push('không tìm thấy tài sản để chụp trang chi tiết');
  }
  for (const p of paths) {
    errors.length = 0;
    const res = await page.goto(`${BASE}${p}`);
    await page.waitForLoadState('networkidle');
    const status = res?.status();
    const text = ((await page.locator('main, #root').first().innerText()) || '').trim();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    const name = `${role}-${PREFIX}-${p.replaceAll('/', '_').replace(/_[0-9a-f-]{36}$/, '_ID')}`;
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
    const problems = [];
    if (status !== 200) problems.push(`HTTP ${status}`);
    if (text.length < 20) problems.push('trang trắng/thiếu nội dung');
    if (overflow) problems.push('tràn ngang');
    // Admin không gắn hồ sơ nhân viên: API /me, /leave-balances/me trả 400 là hành vi đúng (UI hiện thông báo thân thiện).
    const expected = role === 'admin' && (p === '/me' || p === '/leave');
    const real = errors.filter((e) => !(expected && e.includes('status of 400')));
    if (real.length) problems.push(...real);
    const line = `${role} ${p}: ${problems.length ? 'LỖI ' + problems.join('; ') : 'OK'}`;
    console.log(line);
    if (problems.length) failures.push(line);
  }
  await ctx.close();
}
await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} trang lỗi`);
  process.exit(1);
}
