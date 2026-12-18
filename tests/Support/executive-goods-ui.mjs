import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import puppeteer from 'puppeteer';

const manifest = JSON.parse(await readFile('public/build/manifest.json', 'utf8'));
const entry = manifest['resources/js/app.tsx'];
const dir = join(tmpdir(), 'executive-goods-check');
await mkdir(dir, { recursive: true });
const root = 'http://localhost/gasan-4905/executive/goods-distribution';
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
        if (!req.isNavigationRequest()) return req.respond({ status: 204 });
        const props = {
            currentMunicipality: { id: 'm', slug: 'gasan-4905', name: 'Gasan', settings: null },
            auth: {
                user: { id: 'staff', first_name: 'Test', last_name: 'Staff' },
                roles: { isAdmin: true, isSuperAdmin: false },
                permissions: ['executive.access', 'executive.goods_distribution.view'],
            },
            flash: {},
            errors: {},
            today: '2026-12-17',
            asOf: '2026-12-17T09:00:00+08:00',
            filters: { from: '2026-01-01', to: '2026-12-17' },
            options: {
                programs: { a: 'AICS Food Commodities' },
                items: { rice: 'Commercial rice (ITM-000001)' },
                storage_locations: { b: 'Warehouse' },
            },
            inventory: {
                stock: [
                    {
                        id: 'rice',
                        name: 'Commercial rice',
                        code: 'ITM-000001',
                        base_unit: 'kg',
                        balance: '150',
                        reserved: '10',
                        available: '140',
                        with_staff: '20',
                    },
                ],
                received: [],
                expiry: [],
            },
            distribution: {
                people: 10,
                releases: 12,
                entries: 24,
                missing: 1,
                bulk: 3,
                closed: 2,
                outstanding: 1,
                places: ['DILI'],
                rows: [{ item: 'rice', unit: 'kg', month: '2026-12', program: 'a', place: 'DILI', total: '80', bulk: '60', individual: '20' }],
            },
            disposals: { pending: 1, held: 0, completed: 0, lines: [] },
        };
        const data = JSON.stringify({ component: 'Executive/GoodsDistribution/Index', url: url.pathname, version: 'test', props });
        return req.respond({
            contentType: 'text/html',
            body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${entry.css.map((file) => '<link rel="stylesheet" href="/build/' + file + '">').join('')}</head><body><div id="app" data-page='${data}'></div><script type="module" src="/build/${entry.file}"></script></body></html>`,
        });
    });
    for (const width of [360, 768, 1440]) {
        await page.setViewport({ width, height: 1000 });
        await page.goto(root);
        await page.waitForSelector('main');
        assert.equal(await page.$$eval('main a[href*="/report/"]', (links) => links.length), 2);
        assert.equal(await page.$eval('main nav [aria-current]', (tab) => tab.textContent.trim()), 'Overview');
        assert.ok(await page.$eval('main', (main) => main.innerText.includes('Ready to give') && main.innerText.includes('140 kg')));
        assert.equal(await page.$eval('#executive-report-filters', (form) => getComputedStyle(form).display), 'none');
        await page.screenshot({ path: join(dir, width + '.png'), fullPage: true });
        await page.click('[aria-controls="executive-report-filters"]');
        assert.equal(await page.$eval('#executive-report-filters', (form) => getComputedStyle(form).display), 'grid');
        await page.click('[aria-controls="executive-report-filters"]');
        await page.evaluate(() => [...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'View all stock').click());
        await page.waitForFunction(() => document.activeElement?.textContent.trim() === 'Stock');
        for (const tab of ['Overview', 'Stock', 'Distribution', 'Expiry', 'Disposals']) {
            await page.evaluate((tab) => [...document.querySelectorAll('main nav button')].find((b) => b.textContent.trim() === tab).click(), tab);
            await page.waitForFunction((tab) => document.querySelector('main nav [aria-current]')?.textContent.trim() === tab, {}, tab);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, tab + ' ' + width);
            if (tab === 'Distribution') assert.ok(await page.evaluate(() => document.body.innerText.includes('80 kg')));
        }
    }
    assert.deepEqual(errors, []);
    console.log(dir);
} finally {
    await browser.close();
}
