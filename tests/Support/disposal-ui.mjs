import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import puppeteer from 'puppeteer';

const manifest = JSON.parse(await readFile('public/build/manifest.json', 'utf8'));
const entry = manifest['resources/js/app.tsx'];
const dir = join(tmpdir(), 'gd-disposal-check');
await mkdir(dir, { recursive: true });
const root = 'http://localhost/gasan-4905/goods-distribution/disposals';
const capabilities = ['view', 'prepare', 'approve', 'dispose'];
const line = {
    stock_receipt_line_id: 'batch',
    item_name_snapshot: 'Commercial rice',
    base_unit: 'kg',
    quantity: '20.000',
    balance: '250',
    disposable: '250',
    reason: 'damaged',
    receipt_reference_snapshot: 'GR-2026-000001',
    source_name_snapshot: 'AICS',
    expires_on: '2027-01-01',
};
const record = {
    id: 'test',
    status: 'approved',
    reference: 'DSP-2026-000001',
    created: '2026-12-01',
    creator: 'Test staff',
    storage_name_snapshot: 'Warehouse',
    program_name_snapshot: 'AICS Food Commodities',
    lines_count: 1,
    lines: [line],
    program_id: 'a',
    storage_location_id: 'b',
};
const browser = await puppeteer.launch({ headless: true, ...(process.env.GOODS_UI_BROWSER ? { executablePath: process.env.GOODS_UI_BROWSER } : {}) });
try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setRequestInterception(true);
    page.on('request', async (req) => {
        const url = new URL(req.url());
        if (url.pathname.startsWith('/build/assets/')) {
            const file = await readFile('public' + url.pathname);
            return req.respond({ contentType: url.pathname.endsWith('.css') ? 'text/css' : 'application/javascript', body: file });
        }
        if (url.pathname.endsWith('/batches')) return req.respond({ contentType: 'application/json', body: JSON.stringify({ data: [line] }) });
        if (!req.isNavigationRequest()) return req.respond({ status: 204 });
        const screen = url.searchParams.get('screen');
        const props = {
            currentMunicipality: { id: 'm', slug: 'gasan-4905', name: 'Gasan', settings: null },
            auth: {
                user: { id: 'staff', first_name: 'Test', last_name: 'Staff' },
                roles: { isAdmin: true, isSuperAdmin: false },
                permissions: ['goods_distribution.access', ...capabilities.map((k) => 'goods_distribution.disposals.' + k)],
            },
            flash: {},
            errors: {},
            screen,
            capabilities,
            filters: {},
            options: {
                programs: [{ id: 'a', name: 'Food' }],
                locations: [{ id: 'b', name: 'Warehouse' }],
                reasons: ['damaged'],
                methods: ['destruction'],
                statuses: ['approved'],
            },
            record: screen === 'show' ? record : null,
            history: [],
            attachments: [],
            listing: { data: [record], total: 1, page: 1, last: 1 },
        };
        const data = JSON.stringify({ component: 'GoodsDistribution/Disposals', url: url.pathname, version: 'test', props });
        return req.respond({
            contentType: 'text/html',
            body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${entry.css.map((file) => '<link rel="stylesheet" href="/build/' + file + '">').join('')}</head><body><div id="app" data-page='${data}'></div><script type="module" src="/build/${entry.file}"></script></body></html>`,
        });
    });
    const click = async (label) => {
        await page.evaluate((label) => {
            const el = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(label));
            if (!el) throw Error(label);
            el.click();
        }, label);
    };
    for (const width of [360, 768, 1440]) {
        await page.setViewport({ width, height: 900 });
        for (const screen of ['list', 'create', 'show']) {
            await page.goto(root + '?screen=' + screen);
            await page.waitForSelector('main', { timeout: 8000 });
            if (screen === 'create') {
                const selects = await page.$$('main select');
                await selects[0].select('a');
                await selects[1].select('b');
                await click('Add item');
                await page.waitForFunction(() => document.body.innerText.includes('Commercial rice'));
                await click('Commercial rice');
                await page.type('main input[inputmode="decimal"]', '20');
                await page.waitForFunction(() => document.body.innerText.includes('230 kg'));
            }
            if (screen === 'show') {
                await click('Mark as disposed');
                await page.waitForSelector('[role=dialog]');
            }
            assert.equal(
                await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth > innerWidth ||
                        [...document.querySelectorAll('main,[role=dialog]')].some((e) => e.scrollWidth > e.clientWidth + 2),
                ),
                false,
                screen + ' ' + width,
            );
            await page.screenshot({ path: join(dir, screen + '-' + width + '.png') });
        }
    }
    assert.deepEqual(errors, []);
    console.log('Disposal list, batch picker, balance preview and confirmation passed:', dir);
} finally {
    await browser.close();
}
