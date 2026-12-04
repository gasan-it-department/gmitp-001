import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer';

// Drive the compiled map with fixture records and a fake phone location.
const build = path.resolve('public/build');
const manifest = JSON.parse(await readFile(path.join(build, 'manifest.json'), 'utf8'));
const entry = manifest['resources/js/app.tsx'];
const municipality = { id: 'municipality', name: 'Gasan', slug: 'gasan-4905', settings: null };
const site = { id: 'site-1', name: 'Gasan Cemetery' };
const mapPath = '/gasan-4905/cemetery/admin/sites/site-1/map';
const locatorPath = '/gasan-4905/cemetery/locator';
const reviewPath = '/gasan-4905/cemetery/admin/sites/site-1/locator-review';
const api = '/api/cemetery-sites/site-1/map';
const coordinates = [121.85, 13.318];
const saveRequests = [];
const blockInventoryRequests = [];
const reviewChanges = [];
let locatorVisible = false;
const backgroundsForReview = [{ id: 'clean', category: 'clean', name: 'Approved site plan', active: true, public_locator: false }];
const fixtureReference = {
    site_id: site.id,
    bounds: [121.849, 13.317, 121.851, 13.319],
    attribution: 'Test illustration',
    url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=',
};
const fixtureStreetTile = Buffer.from(fixtureReference.url.split(',')[1], 'base64');
let adminBackground = null;
const fixtureStreetMap = { url: '/street-tiles/{z}/{x}/{y}.png', attribution: 'Fixture street map', maxNativeZoom: 19 };
const publicWalking = {
    markers: [
        { id: 'gate', kind: 'gate', label: 'Main Gate', point: [121.849, 13.318] },
        { id: 'chapel', kind: 'landmark', label: 'Chapel <East>', point: [121.8503, 13.31824] },
        { id: 'junction', kind: 'junction', label: 'Walkway access point', point: [121.8497, 13.318] },
        { id: 'spur', kind: 'junction', label: 'Walkway access point', point: [121.8501, 13.31785] },
        { id: 'disconnected', kind: 'junction', label: 'Walkway access point', point: [121.8506, 13.3179] },
    ],
    walkways: [
        { start_id: 'gate', end_id: 'junction', points: [[121.8494, 13.3181]] },
        { start_id: 'junction', end_id: 'chapel', points: [] },
        { start_id: 'junction', end_id: 'spur', points: [] },
    ],
};
const publicOverview = {
    ...site,
    boundary: [[121.849, 13.317], [121.851, 13.317], [121.851, 13.319], [121.849, 13.319]],
    sections: [{ label: 'Section A', points: [[121.85, 13.3172], [121.8509, 13.3172], [121.8509, 13.3188], [121.85, 13.3188]] }],
    pins: [
        { label: 'Section A / Lot <2>', point: [121.85063, 13.3175] },
        { label: 'Section A / Lot 1', point: [121.8504, 13.3183] },
        { label: 'Section A / Apartment 1', point: [121.8504, 13.3183] },
    ],
};
const reviewRows = [
    { id: 'pedro', preview: { name: 'Pedro Santos', site: site.name, section: 'Section A', plot: 'Lot 1', precision: 'Plot location', points: [[121.8504, 13.3183]], walkway_access_id: 'chapel' } },
    { id: 'maria', preview: { name: 'Maria Santos', site: site.name, section: 'Section A', plot: 'Lot 2', precision: 'Not mapped', points: [] } },
];
let walkingNetwork = { version: 0, markers: [], walkways: [], plot_access: [] };
const locations = new Map([
    ['apartment', { kind: 'plot', plot_id: 'apartment', points: [[121.8501, 13.3181]], version: 4 }],
    ['section', { kind: 'section', section_id: 'section', points: [[121.85, 13.3185]], version: 1 }],
]);
const targets = [
    { id: site.id, kind: 'site', label: site.name, parent_id: null },
    { id: 'section-a', kind: 'section', label: 'Section A', parent_id: site.id },
    { id: 'section-c', kind: 'section', label: 'Section C', parent_id: site.id },
    { id: 'block-b', kind: 'block', label: 'Block B', parent_id: 'section-a' },
    { id: 'block-c', kind: 'block', label: 'Block C', parent_id: 'section-a' },
    { id: 'block-d', kind: 'block', label: 'Block B', parent_id: 'section-c' },
    { id: 'plot-1', kind: 'plot', label: 'Plot 1', parent_id: 'block-b' },
    { id: 'plot-2', kind: 'plot', label: 'Plot 1', parent_id: 'block-d' },
    { id: 'plot-3', kind: 'plot', label: 'Plot 1', parent_id: 'block-c' },
    { id: 'apartment', kind: 'plot', label: 'Apartment A', parent_id: 'block-b' },
    { id: 'apartment-2', kind: 'plot', label: 'Apartment A', parent_id: 'block-d' },
];
const searchResults = [
    { name: 'Pedro Santos', plot_id: 'plot-1', plot_label: 'Plot 1', decedent_id: 'pedro' },
    { name: 'Maria Santos', plot_id: 'niche-1', plot_label: 'Apartment A-F2-R1-N03', decedent_id: 'maria' },
    { name: 'Plot 1', plot_id: 'plot-1', plot_label: 'Plot 1', decedent_id: null },
    { name: 'Plot 1', plot_id: 'plot-2', plot_label: 'Plot 1', decedent_id: null },
    { name: 'Apartment A', plot_id: 'apartment', plot_label: 'Apartment A', decedent_id: null },
];
const targetFor = (plotId) => targets.find((target) => target.id === (plotId === 'niche-1' ? 'apartment' : plotId));
const json = (res, data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
};
const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/missing-map-background.webp' || url.pathname.startsWith('/missing-street-tiles/')) {
            res.writeHead(404);
            return res.end();
        }
        if (url.pathname.startsWith('/street-tiles/') || url.pathname === '/admin-reference.png') {
            res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
            return res.end(fixtureStreetTile);
        }
        if (url.pathname.startsWith('/build/')) {
            const file = path.resolve(build, url.pathname.slice('/build/'.length));
            assert.ok(file.startsWith(build + path.sep));
            res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'application/octet-stream');
            return res.end(await readFile(file));
        }
        if (url.pathname.startsWith('/api/gmitp-001-psgc/municipalities/')) {
            return json(res, [{ id: 1, name: 'Gasan', is_city: false }]);
        }
        if (url.pathname === api) return json(res, { data: { targets: targets.filter((target) => target.kind !== 'plot'), locations: [...locations.values()], backgrounds: adminBackground ? [adminBackground] : [] } });
        if (url.pathname === api + '/backgrounds/admin-reference' && req.method === 'PATCH') {
            let raw = '';
            for await (const part of req) raw += part;
            const body = JSON.parse(raw);
            assert.equal(body.version, adminBackground.version);
            adminBackground = { ...adminBackground, active: body.active, version: body.version + 1 };
            return json(res, { data: true });
        }
        const blockInventory = url.pathname.match(/\/blocks\/([^/]+)\/targets$/);
        if (blockInventory && url.pathname.startsWith(api)) {
            const blockId = blockInventory[1];
            blockInventoryRequests.push(blockId);
            return json(res, { data: targets.filter((target) => target.kind === 'plot' && target.parent_id === blockId) });
        }
        if (url.pathname === api + '/walking-network') {
            if (req.method === 'PUT') {
                let raw = '';
                for await (const part of req) raw += part;
                const { reason, ...candidate } = JSON.parse(raw);
                assert.ok(reason);
                if (candidate.version !== walkingNetwork.version) return json(res, { message: 'Walking network changed.' }, 409);
                walkingNetwork = { ...candidate, version: candidate.version + 1 };
            }
            return json(res, { data: walkingNetwork });
        }
        if (url.pathname === api + '/search') {
            const { search, section_id, block_id, unmapped_only } = Object.fromEntries(url.searchParams);
            const hits = searchResults.flatMap((result) => {
                const target = targetFor(result.plot_id);
                const block = targets.find(({ id }) => id === target.parent_id);
                const section = targets.find(({ id }) => id === block.parent_id);
                if (section_id && section_id !== section.id) return [];
                if (block_id && block_id !== block.id) return [];
                if (unmapped_only === '1' && locations.get(target.id)?.points.length) return [];
                if (search ? !result.name.toLowerCase().includes(search.toLowerCase()) : result.decedent_id) return [];
                return [{ ...result, section_name: section.label, block_name: block.label }];
            });
            return json(res, { data: hits });
        }
        if (url.pathname.startsWith(api + '/locate/')) {
            const plot_id = url.pathname.split('/').at(-1);
            const is_apartment = plot_id === 'niche-1';
            const target = targetFor(plot_id);
            const block = targets.find(({ id }) => id === target.parent_id);
            const section = targets.find(({ id }) => id === block.parent_id);
            const location = locations.get(target.id) ?? (section.id === 'section-a' ? locations.get('section') : null);
            return json(res, {
                data: {
                    plot_id,
                    label: is_apartment ? 'Apartment A-F2-R1-N03' : 'Plot 1',
                    section_id: section.id,
                    block_id: block.id,
                    section_name: section.label,
                    block_name: block.label,
                    mapping_target: { id: target.id, label: target.label, is_apartment },
                    points: location?.points ?? [],
                    precision: location?.kind ?? 'unmapped',
                    occupants: [is_apartment ? 'Maria Santos' : 'Pedro Santos'],
                    message: location ? 'Fixture location' : 'Location not yet mapped.',
                },
            });
        }
        if (url.pathname === api + '/location' && req.method === 'PUT') {
            let raw = '';
            for await (const part of req) raw += part;
            const body = JSON.parse(raw);
            saveRequests.push(body);
            const version = locations.get(body.target_id)?.version ?? 0;
            if (version !== body.version) return json(res, { message: 'Location changed. Reload before saving.' }, 409);
            const location = { kind: body.kind, plot_id: body.target_id, points: body.points, version: version + 1 };
            locations.set(body.target_id, location);
            return json(res, { data: location });
        }
        if ((url.pathname === reviewPath || url.pathname === reviewPath + '/images/clean') && req.method !== 'GET') {
            let raw = '';
            for await (const part of req) raw += part;
            const data = raw ? JSON.parse(raw) : {};
            reviewChanges.push(req.method);
            if (req.method === 'PATCH') backgroundsForReview[0].public_locator = data.publish;
            if (req.method === 'POST') locatorVisible = true;
            if (req.method === 'DELETE') locatorVisible = false;
            const query = new URL(req.headers.referer ?? reviewPath, 'http://localhost').search;
            res.writeHead(303, { Location: reviewPath + query });
            return res.end();
        }
        const publicLocator = url.pathname === locatorPath;
        const locatorReview = url.pathname === reviewPath;
        const publicQuery = url.searchParams.get('q') ?? '';
        const imageOnly = url.searchParams.has('image-only');
        const missingBackground = url.searchParams.has('missing-background');
        if (url.pathname !== mapPath && !publicLocator && !locatorReview) {
            res.writeHead(204);
            return res.end();
        }
        const page = {
            component: locatorReview ? 'Cemetery/Public/LocatorReview' : publicLocator ? 'Cemetery/Public/GraveLocator' : 'Cemetery/Admin/Maps/CemeteryMap',
            props: {
                municipality,
                currentMunicipality: municipality,
                site,
                canManage: !url.searchParams.has('viewer'),
                auth: publicLocator
                    ? { user: null, roles: {}, permissions: [] }
                    : { user: { id: 'staff', name: 'Fixture Staff' }, roles: { isAdmin: true }, permissions: ['cemetery.access'] },
                flash: {},
                errors: {},
                ...(publicLocator && {
                    municipality: municipality.slug,
                    available: true,
                    q: publicQuery,
                    viewBounds: [121.78, 13.23, 121.99, 13.40],
                    streetMap: url.searchParams.has('missing-streets')
                        ? { ...fixtureStreetMap, url: '/missing-street-tiles/{z}/{x}/{y}.png' }
                        : fixtureStreetMap,
                    images: [
                        ...(missingBackground ? [{ ...fixtureReference, url: '/missing-map-background.webp', name: 'Unavailable satellite', category: 'satellite' }] : []),
                        { ...fixtureReference, name: 'Approved site plan', category: 'clean' },
                    ],
                    more: false,
                    cemeteries: [imageOnly ? { ...site, boundary: [], sections: [], pins: [] } : publicOverview],
                    walkingBySite: imageOnly ? {} : { [site.id]: publicWalking },
                    results: publicQuery ? [{
                        name: 'Pedro Santos',
                        site: site.name,
                        site_id: site.id,
                        plot: 'Lot 1',
                        precision: url.searchParams.has('unmapped') ? 'Not mapped' : url.searchParams.has('area') ? 'Section area only' : 'Plot location',
                        points: url.searchParams.has('unmapped') ? [] : [[121.8504, 13.3183]],
                        walkway_access_id: url.searchParams.has('area') || url.searchParams.has('unmapped') ? null : 'chapel',
                    }, ...(url.searchParams.has('two') ? [{
                        name: 'Maria Santos',
                        site: site.name,
                        site_id: site.id,
                        plot: 'Lot 2',
                        precision: 'Plot location',
                        points: [[121.8506, 13.318]],
                        walkway_access_id: 'disconnected',
                    }] : [])] : [],
                }),
                ...(locatorReview && {
                    municipality: municipality.slug,
                    site: site.id,
                    siteName: site.name,
                    q: url.searchParams.get('q') ?? '',
                    rows: url.searchParams.get('q') ? reviewRows.filter(({ preview }) => preview.name.toLowerCase().includes(url.searchParams.get('q').toLowerCase())) : [],
                    more: false,
                    visible: locatorVisible,
                    summary: { total: 2, mapped: 1 },
                    images: backgroundsForReview,
                    publishedImages: backgroundsForReview.filter(({ public_locator }) => public_locator).map((background) => ({ ...background, ...fixtureReference })),
                    previewWalking: publicWalking,
                }),
            },
            url: req.url,
            version: null,
        };
        if (req.headers['x-inertia']) {
            res.setHeader('X-Inertia', 'true');
            return json(res, page);
        }
        res.setHeader('Content-Type', 'text/html');
        const data = JSON.stringify(page).replaceAll('&', '&amp;').replaceAll("'", '&#39;');
        return res.end(
            `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">${entry.css.map((file) => `<link rel="stylesheet" href="/build/${file}">`).join('')}</head><body><div id="app" data-page='${data}'></div><script type="module" src="/build/${entry.file}"></script></body></html>`,
        );
    } catch (error) {
        json(res, { message: String(error) }, 500);
    }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
    browser = await puppeteer.launch({ headless: true, executablePath: process.env.CEMETERY_UI_BROWSER });
    const page = await browser.newPage();
    await page.setViewport({ width: 320, height: 680, hasTouch: true });
    const errors = [];
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => errors.push(error.stack ?? String(error)));
    await page.evaluateOnNewDocument(() => {
        window.locationMock = { requests: [], watches: 0, cleared: [] };
        navigator.geolocation.watchPosition = (success, fail, options) => {
            const id = ++window.locationMock.watches;
            window.locationMock.requests.push({ id, success, fail, options });
            window.locationMock.watchSuccess = success;
            return id;
        };
        navigator.geolocation.clearWatch = (id) => window.locationMock.cleared.push(id);
    });
    const button = (label) => `::-p-xpath(//button[normalize-space(.)="${label}"])`;
    const click = (label) => page.locator(button(label)).click();
    const show = (label) => page.waitForSelector(button(label), { visible: true });
    const byLabel = (label) => `::-p-xpath(//label[normalize-space(.)="${label}"]/input)`;
    const setChecked = async (label, checked) => {
        const input = await page.waitForSelector(byLabel(label), { visible: true });
        if ((await input.evaluate((el) => el.checked)) !== checked) await input.press('Space');
        assert.equal(await input.evaluate((el) => el.checked), checked, label);
    };
    const result = (label) => `::-p-xpath(//button[contains(@class, "cemetery-map-result") and span[normalize-space(.)="${label}"]])`;
    const find = async (name) => {
        await page.locator('input[type="search"]').fill('Santos');
        await click('Search');
        await page.locator(result(name)).click();
        await page.waitForFunction(() => Boolean(document.querySelector('.cemetery-map-selection strong')));
    };
    const sendReading = async (accuracy, point = coordinates) => {
        await page.waitForFunction(() => window.locationMock.requests.length > 0);
        await page.evaluate(
            (longitude, latitude, accuracy) => window.locationMock.requests.at(-1).success({ coords: { longitude, latitude, accuracy } }),
            ...point,
            accuracy,
        );
    };
    const waitForCaptureDraft = async () => {
        await page.waitForSelector('.cemetery-capture-accuracy', { visible: true }).catch(async (error) => {
            const geometry = await page.$eval('.leaflet-container', (el) => ({
                size: [el.clientWidth, el.clientHeight],
                path: el.querySelector('.cemetery-capture-accuracy')?.outerHTML,
                marker: el.querySelector('.cemetery-capture-pin')?.outerHTML,
                svg: el.querySelector('svg')?.outerHTML.slice(0, 400),
            }));
            throw new Error(`Accuracy circle did not render: ${JSON.stringify(geometry)}; browser errors: ${errors.join('; ')}`, { cause: error });
        });
    };
    const provideReading = async (accuracy) => {
        await sendReading(accuracy);
        await waitForCaptureDraft();
    };
    const waitForStoppedReading = () =>
        page.waitForFunction(() => window.locationMock.cleared.includes(window.locationMock.requests.at(-1)?.id));

    await page.goto(origin + mapPath);
    const sectionSelect = 'select[name="section_id"]';
    const blockSelect = 'select[name="block_id"]';
    await page.waitForSelector(`${sectionSelect} option[value="section-a"]`);
    for (const group of ['Workspace mode', 'Map view']) {
        const controls = await page.$$eval(`[aria-label="${group}"] button`, (buttons) =>
            buttons.map((button) => {
                const { width, top, height } = button.getBoundingClientRect();
                return { width, top, height };
            }),
        );
        assert.equal(controls.length, 2);
        assert.equal(controls[0].top, controls[1].top);
        assert.ok(Math.abs(controls[0].width - controls[1].width) <= 1);
        assert.ok(controls.every(({ height }) => height >= 44));
    }
    const editorCompass = '.cemetery-map-panel [aria-label^="Map orientation"]';
    assert.ok(await page.$eval(editorCompass, (element) => element.getBoundingClientRect().width <= 44), 'Use a compact north indicator on phones');
    await click('Find a grave');
    await page.waitForFunction(() => {
        const tools = document.querySelector('.cemetery-map-tools');
        const map = document.querySelector('.cemetery-map-panel');
        const form = tools.querySelector('form');
        const results = tools.querySelector('.cemetery-map-results');
        return document.activeElement === tools &&
            map.getBoundingClientRect().bottom < form.getBoundingClientRect().top &&
            form.getBoundingClientRect().bottom <= results.getBoundingClientRect().top &&
            form.getBoundingClientRect().top > 0 &&
            form.getBoundingClientRect().top < innerHeight;
    });
    const mobileSearch = await page.$eval('.cemetery-map-search-form', (form) => {
        const submit = form.querySelector('button[type="submit"]');
        const touchTargets = form.querySelectorAll('input[type="search"], select, .cemetery-map-search-unmapped, button');
        return {
            fullWidth: Math.abs(submit.getBoundingClientRect().width - form.getBoundingClientRect().width) < 1,
            touchSized: [...touchTargets].every((target) => target.getBoundingClientRect().height >= 44),
            inputFontSize: getComputedStyle(form.querySelector('input[type="search"]')).fontSize,
        };
    });
    assert.deepEqual(mobileSearch, { fullWidth: true, touchSized: true, inputFontSize: '16px' });
    assert.ok(await page.$eval('.cemetery-map-location button', (el) =>
        el.getBoundingClientRect().height >= 44 && el.offsetWidth === el.parentElement.clientWidth,
    ), 'Give the separate location action a full-width touch target');
    assert.equal(await page.$eval(blockSelect, (el) => el.disabled), true);
    await page.select(sectionSelect, 'section-a');
    assert.deepEqual(await page.$$eval(`${blockSelect} option`, (options) => options.map((option) => option.value)), ['', 'block-b', 'block-c']);
    await page.select(blockSelect, 'block-b');
    await page.select(sectionSelect, 'section-c');
    assert.equal(await page.$eval(blockSelect, (el) => el.value), '');
    assert.deepEqual(await page.$$eval(`${blockSelect} option`, (options) => options.map((option) => option.value)), ['', 'block-d']);
    await click('Search');
    await page.locator(result('Plot 1')).click();
    await page.waitForFunction(() => document.activeElement.matches('.cemetery-map-selection') &&
        document.activeElement.textContent.includes('Location not yet mapped.'));
    const selectedPlot = '.cemetery-map-selection';
    assert.equal(await page.$eval(selectedPlot + ' [data-precision]', (el) => el.dataset.precision), 'unmapped');
    assert.match(await page.$eval(selectedPlot, (el) => el.textContent), /Interred here.*Pedro Santos/);
    const pinActions = await page.$$eval('[aria-label="Plot pin actions"] button', (buttons) => buttons.map((button) => {
        const { width, height, top } = button.getBoundingClientRect();
        return { width, height, top };
    }));
    assert.equal(pinActions.length, 2);
    assert.equal(pinActions[0].top, pinActions[1].top);
    assert.ok(Math.abs(pinActions[0].width - pinActions[1].width) < 1 && pinActions.every(({ height }) => height >= 44));
    assert.ok(await page.$eval(selectedPlot + ' label', (el) => el.getBoundingClientRect().height >= 44), 'The path toggle is touch-sized');
    await page.select(sectionSelect, 'section-a');
    await page.select(blockSelect, 'block-b');
    await page.locator('.cemetery-map-search-unmapped').click();
    assert.equal(await page.$eval('input[name="unmapped_only"]', (el) => el.checked), true, 'The filter row is tappable');
    await click('Search');
    await page.waitForSelector(result('Plot 1'), { visible: true });
    assert.match(await page.$eval('.cemetery-map-results', (el) => el.textContent), /Section A \/ Block B/);
    assert.equal(await page.$$('.cemetery-map-result').then((buttons) => buttons.length), 1);
    await page.locator('input[type="search"]').fill('1');
    await click('Search');
    await page.waitForSelector(result('Plot 1'), { visible: true });
    assert.equal(await page.evaluate(() => document.activeElement.matches('.cemetery-map-panel')), false, 'Submitting search does not jump to the map');
    await find('Pedro Santos');
    assert.equal(await page.evaluate(() => document.activeElement.matches('.cemetery-map-panel')), true, 'Selecting a mapped result jumps to the map');
    assert.equal(await page.$eval(selectedPlot + ' [data-precision]', (el) => el.dataset.precision), 'section', 'A section fallback is distinct from a plot pin');
    assert.equal(await page.$eval('input[type="search"]', (el) => el.value), 'Santos');
    assert.match(await page.$eval('.cemetery-map-selection', (el) => el.textContent), /Section A \/ Block B/);
    await click('Capture Plot Location');
    await page.waitForFunction(() => window.locationMock.watches === 1);
    assert.deepEqual(await page.evaluate(() => window.locationMock.requests[0].options), {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
    });
    await page.evaluate(() => window.locationMock.requests.at(-1).fail({ code: 1 }));
    await page.waitForFunction(() => document.querySelector('.cemetery-map-capture')?.textContent.includes('permission was denied'));
    await waitForStoppedReading();
    assert.equal(await page.$(button('Save Plot Location')), null);
    await click('Retry Location');
    await page.waitForFunction(() => window.locationMock.watches === 2);
    const coarsePoint = [coordinates[0] + 0.001, coordinates[1]];
    await sendReading(72, coarsePoint);
    await page.waitForFunction(() => document.querySelector('.cemetery-map-capture')?.textContent.includes('Best accuracy so far: 72 m.'));
    assert.equal(await page.$(button('Save Plot Location')), null, 'A coarse first fix is not ready to save');
    await sendReading(8);
    await sendReading(31, coarsePoint);
    await waitForCaptureDraft();
    await waitForStoppedReading();
    assert.equal(saveRequests.length, 0, 'Preview must never write a pin');
    assert.match(await page.$eval('.cemetery-map-capture', (el) => el.textContent), /Reported accuracy: 8 m/);
    assert.equal(await page.$('::-p-xpath(//label[normalize-space(.)="Replace the existing plot pin"])'), null, 'A section fallback is not an existing plot pin');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    const verifyPin = 'I verified the pin marks the correct plot';
    assert.equal(await page.$eval(button('Save Plot Location'), (el) => el.disabled), true, 'A weak fix needs explicit review');
    await setChecked(verifyPin, true);
    assert.equal(await page.$eval(button('Save Plot Location'), (el) => el.disabled), false);
    await page.click('[aria-label="Cemetery map"]', { offset: { x: 45, y: 90 } });
    assert.equal(await page.$eval(button('Save Plot Location'), (el) => el.disabled), true, 'Adjusting the pin requires a fresh review');
    await setChecked(verifyPin, true);
    await click('Save Plot Location');
    await page.waitForSelector('.cemetery-map-capture', { hidden: true });
    await page.waitForSelector(selectedPlot + ' [data-precision="plot"]');
    await page.waitForFunction(() => document.querySelector('.cemetery-map-results p')?.textContent === 'No records match this search and filters.');
    const first = saveRequests.at(-1);
    assert.equal(first.target_id, 'plot-1');
    assert.equal(first.version, 0);
    assert.notDeepEqual(first.points[0], coordinates);
    assert.match(first.reason, /accuracy: 8 m\. Pin adjusted/);
    await page.waitForFunction(() => !document.querySelector('select[name="section_id"]').matches(':disabled'));
    await (await page.waitForSelector(button('Clear filters'))).press('Enter');
    await page.waitForFunction(() => document.querySelector('select[name="section_id"]').value === '');
    assert.equal(await page.$eval(sectionSelect, (el) => el.value), '');
    assert.equal(await page.$eval('input[name="unmapped_only"]', (el) => el.checked), false);

    await page.setViewport({ width: 1366, height: 850 });
    await page.waitForFunction((selector) => document.querySelector(selector)?.getBoundingClientRect().width >= 64, {}, editorCompass);
    assert.ok(await page.evaluate(() =>
        document.querySelector('.cemetery-map-tools').getBoundingClientRect().right <
        document.querySelector('.cemetery-map-panel').getBoundingClientRect().left,
    ), 'Desktop search stays alongside the map');
    await find('Maria Santos');
    await click('Capture Plot Location');
    await click('Cancel Capture');
    await waitForStoppedReading();
    await sendReading(1, [0, 0]);
    assert.equal(await page.$('.cemetery-capture-pin'), null, 'Late reading must not restore a canceled capture');
    await click('Capture Plot Location');
    await provideReading(4);
    assert.match(await page.$eval('.cemetery-map-capture', (el) => el.textContent), /not a separate pin for the niche/);
    await show('Save Plot Location');
    assert.equal(await page.$eval(button('Save Plot Location'), (el) => el.disabled), true);
    await page.click('.cemetery-map-capture input[type="checkbox"]');
    locations.get('apartment').version = 5;
    await click('Save Plot Location');
    await page.waitForFunction(() => document.body.textContent.includes('This plot pin changed while you were working'));
    assert.equal(saveRequests.at(-1).version, 4, 'A concurrent edit must not be silently overwritten');
    await click('Capture Plot Location');
    await sendReading(32, coarsePoint);
    await provideReading(4);
    await waitForStoppedReading();
    await page.click('.cemetery-map-capture input[type="checkbox"]');
    await click('Save Plot Location');
    await page.waitForSelector('.cemetery-map-capture', { hidden: true });
    assert.deepEqual(saveRequests.at(-1), {
        kind: 'plot',
        target_id: 'apartment',
        points: [coordinates],
        version: 5,
        reason: 'On-site location capture. Device-reported accuracy: 4 m.',
    });

    await page.setViewport({ width: 390, height: 750, hasTouch: true });
    await page.goto(origin + mapPath);
    const locatorReview = '.cemetery-map-tools a[href$="/locator-review"]';
    assert.equal(await page.$('header a[href$="/locator-review"]'), null, 'The public locator link should not crowd the heading');
    assert.equal(await page.$(locatorReview), null, 'Find mode should not show publishing tools');
    await click('Edit map');
    await page.waitForSelector(locatorReview, { visible: true });
    await page.locator('::-p-xpath(//summary[normalize-space(.)="Draw boundaries"])').click();
    const targetSelect = 'select[aria-label="Boundary to edit"]';
    const plotCard = '[aria-label="Selected plot"]';
    const mapOptions = () =>
        page.$$eval(targetSelect + ' option', (options) => Object.fromEntries(options.map((option) => [option.value, option.textContent.trim()])));
    const selectedMapTarget = () => page.$eval(targetSelect, (el) => el.value);
    await page.waitForSelector(`${targetSelect} option[value="section-a"]`);
    const allOptions = await mapOptions();
    assert.deepEqual(allOptions, { '': 'Choose a boundary', [site.id]: site.name, 'section-a': 'Section A', 'section-c': 'Section C' });
    assert.deepEqual(blockInventoryRequests, [], 'Find mode and unscoped editing must not load plot inventories');
    assert.equal(await selectedMapTarget(), '');
    await page.select(sectionSelect, 'section-a');
    const sectionOptions = await mapOptions();
    assert.deepEqual(sectionOptions, {
        '': 'Choose a boundary', [site.id]: site.name, 'section-a': 'Section A',
        'block-b': 'Section A / Block B', 'block-c': 'Section A / Block C',
    });
    assert.deepEqual(blockInventoryRequests, [], 'A multi-block section alone must not load plots');
    await page.select(blockSelect, 'block-b');
    assert.deepEqual(blockInventoryRequests, [], 'Boundary editing must not load the block inventory');
    assert.equal(await page.$('input[type="search"]'), null, 'Edit mode shows area filters without search');
    assert.deepEqual(await mapOptions(), {
        '': 'Choose a boundary',
        [site.id]: site.name,
        'section-a': 'Section A',
        'block-b': 'Section A / Block B',
    });
    assert.equal(await selectedMapTarget(), '', 'An area filter must not pick a record automatically');

    await page.select(targetSelect, 'block-b');
    await click('Draw boundary');
    await page.click('[aria-label="Cemetery map"]', { offset: { x: 45, y: 90 } });
    await show('Discard draft');
    await page.locator('::-p-xpath(//label[contains(., "Change reason")]/input)').fill('Fixture draft');
    await page.select(blockSelect, '');
    assert.equal(await selectedMapTarget(), 'block-b', 'Broadening the area must keep the same draft target');
    assert.equal((await mapOptions()).apartment, undefined, 'Broadening must not restore all plot choices');
    await show('Discard draft');
    await page.select(blockSelect, 'block-b');

    let warning = '';
    page.once('dialog', (dialog) => {
        warning = dialog.message();
        void dialog.dismiss();
    });
    await page.select(sectionSelect, 'section-c');
    assert.match(warning, /Discard the unsaved location for Section A \/ Block B/);
    assert.equal(await page.$eval(sectionSelect, (el) => el.value), 'section-a');
    assert.equal(await selectedMapTarget(), 'block-b');
    assert.equal(await page.$eval(button('Save location'), (el) => el.disabled), false);

    page.once('dialog', (dialog) => void dialog.accept());
    await page.select(sectionSelect, 'section-c');
    assert.equal(await selectedMapTarget(), '');
    await page.waitForSelector(button('Discard draft'), { hidden: true });
    assert.equal(await page.$(button('Save location')), null);
    assert.equal(await page.$eval(blockSelect, (el) => el.value), 'block-d', 'Auto-select the only block when editing');
    assert.equal((await mapOptions())[site.id], site.name, 'Site boundary must stay available when filtered');
    assert.equal((await mapOptions())['plot-2'], undefined);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

    await page.goto(origin + mapPath);
    const mapCanvas = '[aria-label="Cemetery map"]';
    const waitForNetworkSave = () =>
        page.waitForSelector('::-p-xpath(//button[normalize-space(.)="Cancel walking edit" or normalize-space(.)="Cancel drawing"])', { hidden: true });
    await find('Pedro Santos');
    await setChecked('Show Path', true);
    await page.waitForFunction(() => document.querySelector('.cemetery-map-selection')?.textContent.includes('No connected walking route'));
    await click('Edit map');
    await page.locator('::-p-xpath(//summary[normalize-space(.)="Edit gates and walkways"])').click();
    await click('Place Main Gate');
    await page.click(mapCanvas, { offset: { x: 75, y: 100 } });
    await click('Save marker');
    await waitForNetworkSave();
    const gate = walkingNetwork.markers.find((marker) => marker.kind === 'gate');
    assert.equal(gate?.label, 'Main Gate');
    await click('Add marker');
    await page.locator(byLabel('Marker name')).fill('Section A access');
    await page.click(mapCanvas, { offset: { x: 175, y: 180 } });
    await click('Save marker');
    await waitForNetworkSave();
    const access = walkingNetwork.markers.find((marker) => marker.kind === 'junction');
    assert.equal(access?.label, 'Section A access');
    for (const [name, x] of [
        ['Chapel', 185],
        ['Nearby landmark', 187],
    ]) {
        await click('Add marker');
        await page.select('::-p-xpath(//label[contains(., "Marker type")]/select)', 'landmark');
        await page.locator(byLabel('Marker name')).fill(name);
        await page.click(mapCanvas, { offset: { x, y: 220 } });
        await click('Save marker');
        await waitForNetworkSave();
    }
    await page.waitForFunction(() => [...document.querySelectorAll('.cemetery-walking-label')].some((el) => el.textContent === 'Chapel'));
    // Leaflet briefly keeps outgoing tooltip elements in the DOM during its fade transition.
    await page.waitForFunction(
        () =>
            ![...document.querySelectorAll('.cemetery-walking-label')].some((el) => ['Nearby landmark', 'Section A access'].includes(el.textContent)),
    );
    const visibleLabels = await page.$$eval('.cemetery-walking-label', (els) => els.map((el) => el.textContent));
    assert.ok(visibleLabels.includes('Main Gate'));
    assert.ok(!visibleLabels.includes('Nearby landmark'));
    assert.ok(!visibleLabels.includes('Section A access'));
    await click('Draw walkway');
    const drawingControls = '[aria-label="Walkway drawing controls"]';
    const assertDrawingControls = async () => {
        const controls = await page.$$eval(drawingControls + ' button', (buttons) => buttons.map((button) => {
            const { width, height, top } = button.getBoundingClientRect();
            return { width, height, top, disabled: button.disabled };
        }));
        assert.equal(controls.length, 3);
        assert.ok(controls.every(({ height }) => height >= 44), 'Each drawing control has a touch-sized target');
        assert.ok(Math.abs(controls[0].width - controls[1].width) < 1);
        assert.equal(controls[0].top, controls[1].top);
        assert.equal(controls[2].width, await page.$eval(drawingControls, (el) => el.getBoundingClientRect().width));
        assert.equal(controls[1].disabled, true);
        assert.equal(controls[2].disabled, true);
        await show('Cancel drawing');
    };
    await assertDrawingControls();
    await page.click(mapCanvas, { offset: { x: 75, y: 100 } });
    await page.click(mapCanvas, { offset: { x: 75, y: 180 } });
    await page.click(mapCanvas, { offset: { x: 175, y: 180 } });
    await click('Finish walkway');
    await setChecked('I checked that this walkway is open and walkable.', true);
    await click('Save walkway');
    await waitForNetworkSave();
    assert.equal(walkingNetwork.walkways[0].points.length, 1);
    const originalWalkway = structuredClone(walkingNetwork.walkways[0]);
    const dragSavedBend = async () => {
        await page.select('::-p-xpath(//label[contains(., "Edit saved walkway")]/select)', originalWalkway.id);
        await setChecked('I checked that this walkway is open and walkable.', true);
        const handle = await page.waitForSelector('.cemetery-walkway-bend', { visible: true });
        await handle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        const box = await handle.boundingBox();
        const x = box.x + box.width / 2,
            y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 26, y + 12, { steps: 6 });
        await page.mouse.up();
        await page.waitForFunction(
            () =>
                ![...document.querySelectorAll('label')].find((el) => el.textContent.includes('I checked that this walkway'))?.querySelector('input')
                    ?.checked,
        );
        assert.deepEqual(walkingNetwork.walkways[0], originalWalkway);
    };
    await dragSavedBend();
    await click('Cancel walking edit');
    await waitForNetworkSave();
    await dragSavedBend();
    await setChecked('I checked that this walkway is open and walkable.', true);
    await click('Save walkway');
    await waitForNetworkSave();
    assert.notDeepEqual(walkingNetwork.walkways[0].points, originalWalkway.points);
    assert.equal(walkingNetwork.walkways[0].points.length, 1);
    assert.equal(walkingNetwork.walkways[0].start_id, originalWalkway.start_id);
    assert.equal(walkingNetwork.walkways[0].end_id, originalWalkway.end_id);
    await click('Draw walkway');
    const tap = (x, y) => page.click(mapCanvas, { offset: { x, y } });
    // Start at the saved access marker; return to an interior bend, undo, then reconnect.
    await tap(175, 180);
    await tap(230, 150);
    await tap(250, 120);
    await tap(275, 120);
    await tap(285, 180);
    await tap(230, 200);
    await tap(232, 151);
    const connected = '::-p-xpath(//*[@role="status" and contains(., "Connected to existing point 2")])';
    await page.waitForSelector(connected);
    assert.equal(await page.$(button('Connect from last point')), null, 'Tapping a draft point reconnects immediately');
    await page.keyboard.down('Control');
    await page.keyboard.press('z');
    await page.keyboard.up('Control');
    await page.waitForSelector(connected, { hidden: true });
    await tap(232, 151);
    await page.waitForSelector(connected);
    await click('Finish walkway');
    await setChecked('I checked that this walkway is open and walkable.', true);
    await click('Save walkway');
    await waitForNetworkSave();
    const rimEdgeCount = walkingNetwork.walkways.length;
    assert.equal(rimEdgeCount, 5, 'The circle is saved without a line across it');

    const previousMarkerIds = new Set(walkingNetwork.markers.map((marker) => marker.id));
    await click('Draw walkway');
    await tap(275, 120);
    await click('Connect here');
    await tap(334, 102);
    await click('Finish walkway');
    await setChecked('I checked that this walkway is open and walkable.', true);
    await click('Save walkway');
    await waitForNetworkSave();
    const connectedWalkways = (id) => walkingNetwork.walkways.filter((e) => e.start_id === id || e.end_id === id);
    const branchEnd = walkingNetwork.markers.find(
        (m) => !previousMarkerIds.has(m.id) && connectedWalkways(m.id).length === 1,
    );
    assert.ok(branchEnd, 'The branch ends at a separate marker');
    const branch = connectedWalkways(branchEnd.id)[0];
    const branchJunction = branch.start_id === branchEnd.id ? branch.end_id : branch.start_id;
    assert.equal(connectedWalkways(branchJunction).length, 3, 'The branch reuses a junction on the rim');
    assert.equal(walkingNetwork.walkways.length, rimEdgeCount + 2, 'Only the junction split and the branch should add edges');
    assert.equal(await page.$eval(button('Link plot access'), (el) => el.disabled), true, 'Linking access needs a block with plots');
    await page.select(sectionSelect, 'section-a');
    await page.select(blockSelect, 'block-b');
    assert.deepEqual(blockInventoryRequests, []);
    await click('Link plot access');
    await page.waitForSelector('select[name="walking_plot"] option[value="plot-1"]');
    assert.deepEqual(blockInventoryRequests, ['block-b']);
    await page.select('select[name="walking_plot"]', 'plot-1');
    await page.select('select[name="walking_access"]', branchEnd.id);
    await click('Save plot access');
    await waitForNetworkSave();
    assert.deepEqual(walkingNetwork.plot_access, [{ plot_id: 'plot-1', marker_id: branchEnd.id }]);

    await click('Find a grave');
    await find('Pedro Santos');
    await page.$eval(button('Layers'), (el) => el.scrollIntoView({ block: 'center' }));
    await click('Layers');
    await setChecked('Show Walkways', true);
    await page.waitForSelector('.cemetery-walkway-line', { visible: true });
    await setChecked('Show Walkways', false);
    await page.waitForSelector('.cemetery-walkway-line', { hidden: true });
    await setChecked('Entrances & Landmarks', false);
    await page.waitForSelector('.cemetery-walking-label', { hidden: true });
    await click('My location');
    await page.evaluate(({ latitude, longitude }) => window.locationMock.watchSuccess({ coords: { latitude, longitude, accuracy: 5 } }), {
        longitude: gate.point[0],
        latitude: gate.point[1],
    });
    await page.waitForSelector('.cemetery-direct-line');
    await setChecked('Show Path', true);
    await page.waitForSelector('.cemetery-walking-route', { visible: true });
    await page.waitForSelector('.cemetery-direct-line', { hidden: true });
    await page.waitForFunction(() =>
        [...document.querySelectorAll('.cemetery-walking-label')].some((label) => label.textContent === 'Start: Main Gate'),
    );
    await setChecked('Show Path', false);
    await page.waitForSelector('.cemetery-walking-route', { hidden: true });

    await page.goto(origin + mapPath + '?viewer');
    await find('Pedro Santos');
    assert.equal(await page.$(button('Capture Plot Location')), null);
    assert.equal(await page.$(button('Place Main Gate')), null);
    await setChecked('Show Path', true);
    await page.waitForSelector('.cemetery-walking-route', { visible: true });
    assert.equal(saveRequests.length, 3);

    await page.goto(origin + mapPath + '?plot=niche-1&mode=edit-pin');
    await page.waitForSelector(plotCard, { visible: true });
    assert.match(await page.$eval(plotCard, (el) => el.textContent), /Section A \/ Block B \/ Apartment A/);
    assert.equal(await page.$(targetSelect), null);
    assert.deepEqual(blockInventoryRequests, ['block-b'], 'The shortcut must not load the block inventory');
    assert.equal(await page.$(sectionSelect), null, 'The selected plot replaces the section picker');
    assert.equal(await page.$(blockSelect), null, 'The selected plot replaces the block picker');
    await show('Place pin on map');
    assert.match(await page.$eval('.cemetery-map-tools', (el) => el.textContent), /One apartment pin serves all of its niches/);
    assert.equal(await page.evaluate(() => window.locationMock.requests.length), 0, 'The shortcut must not request location automatically');
    await click('Use current location');
    await page.waitForFunction(() => window.locationMock.requests.length === 1);
    assert.match(await page.$eval('.cemetery-map-capture', (el) => el.textContent), /Capture location for Apartment A/);
    await click('Cancel Capture');
    await click('Place pin on map');
    await page.click(mapCanvas, { offset: { x: 75, y: 100 } });
    await page.locator('::-p-xpath(//label[contains(., "Change reason")]/input)').fill('Reviewed apartment pin');
    await click('Save location');
    await page.waitForSelector(button('Discard draft'), { hidden: true });
    assert.equal(saveRequests.at(-1).target_id, 'apartment', 'The shortcut must update the apartment, not the niche');
    assert.equal(saveRequests.at(-1).version, 6);

    await page.goto(origin + mapPath + '?plot=plot-2&mode=edit-pin');
    await page.waitForSelector(plotCard, { visible: true });
    await show('Use current location');
    const plotActions = await page.$$eval('[aria-label="Location actions"] button', (buttons) =>
        buttons.map((button) => {
            const { width, height, top } = button.getBoundingClientRect();
            return { width, height, top };
        }),
    );
    assert.equal(plotActions.length, 3);
    assert.ok(plotActions.every(({ height }) => height >= 44));
    assert.equal(plotActions[0].top, plotActions[1].top);
    assert.ok(Math.abs(plotActions[0].width - plotActions[1].width) <= 1);
    assert.equal(await page.$(button('Undo point')), null, 'Hide draft actions until there is a draft');
    assert.equal(await page.$(button('Unlink')), null, 'Do not show Unlink for an unmapped plot');
    assert.equal(await page.$(button('Save location')), null, 'Do not show Save before placing a draft pin');
    assert.match(await page.$eval(plotCard, (el) => el.textContent), /Section C \/ Block B \/ Plot 1/);
    assert.match(await page.$eval('.cemetery-map-tools', (el) => el.textContent), /shared by everyone interred in this plot/);
    assert.equal(await page.$(sectionSelect), null, 'Focused plot editing must not show area filters');
    assert.equal(await page.$('input[type="search"]'), null, 'Focused plot editing does not show the search form');
    assert.ok(await page.$eval(plotCard, (card) =>
        card.getBoundingClientRect().top > document.querySelector('.cemetery-map-panel').getBoundingClientRect().bottom,
    ), 'The selected plot tools stay below the map on phones');
    assert.equal(await page.$(plotCard + ' button'), null, 'The selected plot card only shows plot information');
    await click('Find a grave');
    await page.waitForSelector('input[type="search"]', { visible: true });
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('plot'));
    await page.select(sectionSelect, 'section-a');
    await find('Pedro Santos');
    await click('Edit plot pin');
    await page.waitForSelector(plotCard, { visible: true });
    assert.match(await page.$eval(plotCard, (el) => el.textContent), /Section A \/ Block B \/ Plot 1/);
    await page.waitForFunction(() => new URLSearchParams(location.search).get('plot') === 'plot-1');
    await page.goto(origin + mapPath + '?viewer&plot=niche-1&mode=edit-pin');
    await page.waitForSelector('.cemetery-map-selection strong');
    assert.equal(await page.$(button('Edit map')), null, 'A URL cannot grant edit access');
    assert.equal(saveRequests.length, 4);

    const adminImage = 'img.leaflet-image-layer[src*="admin-reference.png"]';
    adminBackground = {
        ...fixtureReference,
        id: 'admin-reference', url: '/admin-reference.png', name: 'Editor site plan', file_name: 'reference.png',
        category: 'clean', format: 'image', active: true, local_only: false, version: 1,
    };
    await page.goto(origin + mapPath);
    await page.waitForSelector(adminImage, { visible: true });
    assert.doesNotMatch(await page.$eval(adminImage, (image) => image.src), /full_resolution/);
    await click('Layers');
    await setChecked('Load full-resolution image', true);
    await page.waitForSelector(adminImage + '[src*="full_resolution=1"]', { visible: true });
    await setChecked('Load full-resolution image', false);
    await page.waitForSelector(adminImage + ':not([src*="full_resolution"])', { visible: true });
    await click('Edit map');
    await page.locator('::-p-xpath(//summary[normalize-space(.)="Manage reference files"])').click();
    await page.select('::-p-xpath(//label[starts-with(normalize-space(.),"Manage an uploaded file")]/select)', 'admin-reference');
    const changeReason = page.locator('::-p-xpath(//label[normalize-space(.)="Background change reason"]/input)');
    await changeReason.fill('Hide for editing');
    await click('Deactivate background');
    await page.waitForSelector(adminImage, { hidden: true });
    await changeReason.fill('Show again');
    await click('Activate background');
    await page.waitForSelector(adminImage, { visible: true });
    adminBackground = null;

    const connector = '.public-locator-connector';
    const walkways = '.public-locator-walkways';
    const walkingRoute = '.public-locator-walking-route';
    const pinPulse = '.public-locator-pin-pulse';
    const destinationPin = '.public-locator-destination-pin';
    const assertWheelZoom = async (panel) => {
        const canvas = panel + ' .leaflet-container';
        const image = canvas + ' img.leaflet-image-layer';
        await page.waitForSelector(image);
        const initialWidth = await page.$eval(image, (el) => el.width);
        await page.locator(canvas).hover();
        await page.mouse.wheel({ deltaY: -60 });
        await page.waitForFunction((selector, width) => document.querySelector(selector)?.width > width, {}, image, initialWidth);
        const zoomedWidth = await page.$eval(image, (el) => el.width);
        await page.mouse.wheel({ deltaY: 60 });
        await page.waitForFunction((selector, width) => document.querySelector(selector)?.width < width, {}, image, zoomedWidth);
    };
    const publicResult = (label) => `::-p-xpath(//aside[@aria-labelledby="locator-search-heading"]//button[.//span[normalize-space(.)="${label}"]])`;
    const locationNotice = '#locator-burial-details [role="note"][aria-label="Map accuracy"]';
    const updateGps = (longitude) => page.evaluate(
        (lng) => window.locationMock.watchSuccess({ coords: { longitude: lng, latitude: 13.318, accuracy: 12 }, timestamp: Date.now() }),
        longitude,
    );
    await page.goto(origin + locatorPath);
    await page.waitForSelector('#locator-map-panel .leaflet-container', { visible: true });
    assert.equal(await page.$(button('Choose a result')), null, 'No prompt before a search');
    assert.equal(await page.$eval('.cemetery-map-heading h1', (el) => el.textContent), 'GASAN MEMORIAL HERITAGE PARK');
    assert.match(await page.$eval('.cemetery-map-heading', (el) => el.textContent), /Hanapin at alalahanin ang mga mahal sa buhay/);
    await page.waitForSelector('.public-locator-boundary');
    await page.waitForSelector('.public-locator-section');
    await page.waitForSelector('.public-locator-gate');
    await page.waitForSelector('.public-locator-landmark');
    await page.waitForSelector(walkways);
    const streetTiles = '.leaflet-locator-streets-pane .leaflet-tile-loaded';
    const cemeteryImage = '#locator-map-panel img.leaflet-image-layer';
    await page.waitForSelector(streetTiles);
    await page.waitForSelector(cemeteryImage);
    const layerOrder = await page.evaluate(() => ({
        streets: Number(getComputedStyle(document.querySelector('.leaflet-locator-streets-pane')).zIndex),
        cemetery: Number(getComputedStyle(document.querySelector('#locator-map-panel img.leaflet-image-layer').parentElement).zIndex),
    }));
    assert.ok(layerOrder.streets < layerOrder.cemetery, 'Street tiles must sit behind the cemetery overlay');
    assert.equal(await page.$eval(streetTiles, (tile) => tile.referrerPolicy), 'strict-origin-when-cross-origin');
    assert.match(await page.$eval('#locator-map-panel .leaflet-control-attribution', (el) => el.textContent), /Fixture street map/);
    const imageWidth = await page.$eval(cemeteryImage, (el) => el.width);
    await click('Surrounding streets');
    await page.waitForSelector(streetTiles, { hidden: true });
    assert.equal(await page.$eval(cemeteryImage, (el) => el.width), imageWidth, 'Toggling streets must not refit the map');
    assert.doesNotMatch(await page.$eval('#locator-map-panel .leaflet-control-attribution', (el) => el.textContent), /Fixture street map/);
    await click('Surrounding streets');
    await page.waitForSelector(streetTiles);
    assert.equal(await page.$('#locator-burial-details'), null);
    assert.doesNotMatch(await page.$eval('body', (el) => el.innerText), /Pedro Santos|Maria Santos/);
    assert.equal(await page.evaluate(() => window.locationMock.watches), 0);
    const plotDot = '.public-locator-plot';
    await page.locator(plotDot).click();
    assert.equal(await page.$eval('.leaflet-popup-content', (el) => el.textContent), 'Section A / Lot <2>');
    const group = '.public-locator-plot-cluster';
    const overviewWidth = await page.$eval('img.leaflet-image-layer', (el) => el.width);
    assert.match(await page.$eval(group, (el) => el.getAttribute('aria-label')), /2 mapped plots/);
    await page.locator(group).click();
    await page.waitForFunction((width) => document.querySelector('img.leaflet-image-layer')?.width > width, {}, overviewWidth);

    await page.keyboard.down('Shift');
    try {
        for (let i = 0; i < 7 && !(await page.$('.leaflet-control-zoom-out.leaflet-disabled')); i++) {
            const previousWidth = await page.$eval(cemeteryImage, (el) => el.width);
            await page.click('.leaflet-control-zoom-out');
            await page.waitForFunction((selector, width) => document.querySelector(selector)?.width < width, {}, cemeteryImage, previousWidth);
        }
    } finally {
        await page.keyboard.up('Shift');
    }
    await page.waitForSelector('.leaflet-control-zoom-out.leaflet-disabled');
    const regionalWidth = await page.$eval(cemeteryImage, (el) => el.width);
    assert.ok(regionalWidth < overviewWidth, 'Visitors should be able to zoom out from the cemetery to the surrounding area');
    await page.$eval(button('Fit map'), (el) => el.scrollIntoView({ block: 'center' }));
    await click('Fit map');
    await page.waitForFunction((width) => document.querySelector('img.leaflet-image-layer')?.width > width, {}, regionalWidth);

    const streetUnavailable = page.waitForResponse((response) => response.url().includes('/missing-street-tiles/') && response.status() === 404);
    await page.goto(origin + locatorPath + '?image-only&missing-streets');
    await streetUnavailable;
    await page.waitForSelector(cemeteryImage, { visible: true });
    assert.equal(await page.$(plotDot), null);

    const locatorViewport = page.viewport();
    await page.setViewport({ width: 320, height: 680, hasTouch: true });
    await page.goto(origin + locatorPath + '?missing-background');
    const mapPanel = '#locator-map-panel';
    const backgroundError = 'The background image could not load.';
    await page.waitForFunction((text) => document.querySelector('#locator-map-panel')?.textContent.includes(text), {}, backgroundError);
    const mobileControls = await page.$eval(mapPanel, (panel) => {
        const actions = panel.querySelector('[aria-label="Map actions"]');
        const layers = panel.querySelector('[aria-label="Map layers"]');
        const size = (element) => {
            const { top, width, height, right } = element.getBoundingClientRect();
            return { top, width, height, right };
        };
        return {
            actions: Array.from(actions.querySelectorAll('button'), size),
            toggles: Array.from(layers.querySelectorAll('button'), size),
            select: size(layers.querySelector('select')),
            layerEdge: size(layers).right,
            fits: document.documentElement.scrollWidth <= innerWidth + 1,
        };
    });
    for (const buttons of [mobileControls.actions, mobileControls.toggles]) {
        assert.equal(buttons.length, 2);
        assert.equal(buttons[0].top, buttons[1].top, 'Paired controls should sit on the same row on mobile');
        assert.ok(Math.abs(buttons[0].width - buttons[1].width) <= 1, 'Paired controls should have matching widths');
        assert.ok(buttons.every(({ height }) => height >= 44), 'Map controls need room to tap');
    }
    assert.ok(mobileControls.fits && mobileControls.select.right < mobileControls.layerEdge, 'Background picker must not overflow at 320px');
    assert.equal(await page.$(mapPanel + ' img.leaflet-image-layer'), null, 'A failed background should not leave a broken image on the map');
    await page.waitForSelector('.public-locator-gate', { visible: true });
    await page.waitForSelector(walkways);
    await page.select(mapPanel + ' select', fixtureReference.url);
    await page.waitForFunction((text) => {
        const map = document.querySelector('#locator-map-panel');
        return map?.querySelector('img.leaflet-image-layer')?.naturalWidth > 0 && !map.textContent.includes(text);
    }, {}, backgroundError);
    await page.setViewport(locatorViewport);

    for (const areaOnly of [false, true]) {
        await page.goto(origin + locatorPath + '?q=Pedro' + (areaOnly ? '&area' : ''));
        await show('Choose a result');
        assert.equal(await page.$('#locator-burial-details'), null, 'Searching does not select a burial');
        assert.equal(await page.$(pinPulse), null, 'Searching alone does not pulse a pin');
        await click('Choose a result');
        assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Search results');
        await page.locator(publicResult(areaOnly ? 'View burial details' : 'Show on map')).click().catch((error) => {
            throw new Error('Public locator did not render: ' + errors.join('; '), { cause: error });
        });
        await page.waitForSelector(button('Choose a result'), { hidden: true });
        assert.equal(await page.$eval(publicResult('Selected'), (el) => el.getAttribute('aria-pressed')), 'true');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'locator-map-heading');
        assert.match(await page.$eval('#locator-burial-details', (el) => el.textContent), /Pedro Santos.*Lot 1/);
        if (areaOnly) {
            assert.equal(await page.$(pinPulse), null, 'Approximate areas must not pulse');
            await page.waitForSelector(locationNotice, { visible: true });
            assert.match(await page.$eval(locationNotice, (el) => el.textContent), /Exact location not yet mapped.*Section area only.*not the exact grave/);
        } else {
            assert.equal(await page.$(locationNotice), null, 'A mapped plot should not show an unmapped-location notice');
            await page.waitForSelector(pinPulse, { visible: true });
            assert.equal(await page.$eval(pinPulse, (ring) => getComputedStyle(ring).animationIterationCount), '2');
            await page.waitForSelector(pinPulse, { hidden: true });
            await page.waitForSelector(destinationPin, { visible: true });
        }
        assert.equal(await page.$eval('#locator-burial-details', (el) => getComputedStyle(el).borderLeftWidth), '0px');
        await page.waitForSelector('#locator-map-panel [aria-label^="Map orientation"]', { hidden: true });
        await page.waitForFunction(() => Array.from(document.querySelectorAll('.leaflet-tooltip')).some((el) => el.textContent === 'Main Gate'));
        assert.equal(await page.$eval('.public-locator-landmark', (el) => el.getAttribute('aria-label')), 'Chapel <East>');
        await page.waitForFunction(() => !Array.from(document.querySelectorAll('.leaflet-tooltip')).some((el) => el.textContent.includes('Chapel')));
        if (!areaOnly) {
            await page.keyboard.down('Shift');
            await page.click('.leaflet-control-zoom-in');
            await page.keyboard.up('Shift');
            await page.waitForFunction(() => Array.from(document.querySelectorAll('.leaflet-tooltip')).some((el) => el.textContent === 'Chapel <East>'));
            await click('Fit map');
            await page.waitForFunction(() => !Array.from(document.querySelectorAll('.leaflet-tooltip')).some((el) => el.textContent.includes('Chapel')));
        }
        assert.equal(await page.$(connector), null, 'No line before opting into location');
        await click('My location');
        await page.waitForFunction(() => window.locationMock.watches === 1);
        assert.equal(await page.$(pinPulse), null, 'Starting GPS does not restart the pulse');
        if (!areaOnly) {
            const fittedWidth = await page.$eval(cemeteryImage, (el) => el.width);
            await updateGps(122.5);
            await page.waitForFunction(() => document.querySelector('section[aria-label="Location map"] [role="status"]')?.textContent.includes('outside the cemetery map area'));
            assert.equal(await page.$eval(cemeteryImage, (el) => el.width), fittedWidth, 'Out-of-area GPS must not zoom the map out');
            assert.equal(await page.$(connector), null);
        }
        await updateGps(121.85);
        await page.waitForFunction(() => document.querySelector('section[aria-label="Location map"] [role="status"]')?.textContent.includes('12 m'));
        if (areaOnly) {
            assert.equal(await page.$(connector), null, 'An approximate section location must not get a connector');
            assert.equal(await page.$(button('Show walking route')), null, 'An approximate location must not offer a plot route');
        } else {
            await page.waitForSelector(connector);
            const initialPath = await page.$eval(connector, (el) => el.getAttribute('d'));
            await updateGps(121.8501);
            await page.waitForFunction((previous) => document.querySelector('.public-locator-connector')?.getAttribute('d') !== previous, {}, initialPath);
            await updateGps(122.5);
            await page.waitForSelector(connector, { hidden: true });
            await updateGps(121.8501);
            await page.waitForSelector(connector);
            assert.match(await page.$eval('section[aria-label="Location map"] [role="status"]', (el) => el.textContent), /not a walking route/);
            await click('Surrounding streets');
            await page.waitForSelector(streetTiles, { hidden: true });
            assert.ok(await page.$(connector), 'Toggling streets must not stop the GPS connector');
            assert.equal(await page.$(walkways), null, 'General walkways are opt-in');
            await click('Show walkways');
            await page.waitForSelector(walkways);
            assert.equal(await page.$eval(walkways, (el) => el.getAttribute('d').match(/M/g).length), 3);
            await click('Show walking route');
            await page.waitForSelector(walkingRoute);
            assert.equal(await page.$eval(walkingRoute, (el) => el.getAttribute('stroke-dasharray')), null);
            assert.ok(await page.$(connector), 'The solid Main Gate route is separate from the dotted GPS guide');
            assert.equal(await page.evaluate(() => window.locationMock.watches), 1, 'Changing layers must not restart GPS tracking');
            assert.match(await page.$eval('section[aria-label="Location map"]', (el) => el.textContent), /solid green line from Main Gate to Chapel/);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            await click('Show walkways');
            await page.waitForSelector(walkways, { hidden: true });
            assert.ok(await page.$(walkingRoute), 'Hiding the network should not hide the selected route');
        }
        await click('Stop tracking');
        await page.waitForSelector(connector, { hidden: true });
    }
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(origin + locatorPath + '?q=Pedro');
    await page.locator(publicResult('Show on map')).click();
    await page.waitForSelector(destinationPin, { visible: true });
    assert.equal(await page.$(pinPulse), null, 'Reduced motion keeps the selected pin steady');
    await page.emulateMediaFeatures([]);

    await page.goto(origin + locatorPath + '?q=Pedro&unmapped');
    await page.locator(publicResult('View burial details')).click();
    await page.waitForSelector(locationNotice, { visible: true });
    assert.match(await page.$eval(locationNotice, (el) => el.textContent), /Exact location not yet mapped.*Cemetery Office/);
    await page.waitForSelector('.public-locator-gate', { visible: true });
    assert.equal(await page.$(connector), null, 'No destination line for an unmapped record');
    await click('Show walkways');
    await page.waitForSelector(walkways);
    assert.equal(await page.$(button('Show walking route')), null);
    await page.setViewport({ width: 1280, height: 850 });
    await page.goto(origin + locatorPath + '?q=Santos&two');
    await page.waitForSelector('#locator-map-panel [aria-label^="Map orientation"]', { visible: true });
    await page.waitForSelector('#locator-map-panel');
    const layout = await page.evaluate(() => {
        const search = document.querySelector('aside[aria-labelledby="locator-search-heading"]').getBoundingClientRect();
        const map = document.querySelector('#locator-map-panel').getBoundingClientRect();
        return { searchRight: search.right, mapLeft: map.left, mapWidth: map.width };
    });
    assert.ok(layout.mapLeft > layout.searchRight && layout.mapWidth > 600, 'Desktop search and the large map should sit side by side');
    const selectPublicPlace = (name) => page.locator(`::-p-xpath(//aside[@aria-labelledby="locator-search-heading"]//button[strong[normalize-space(.)="${name}"]])`).click();
    await selectPublicPlace('Pedro Santos');
    await assertWheelZoom('#locator-map-panel');
    await click('Show walking route');
    await page.waitForSelector(walkingRoute);
    await selectPublicPlace('Maria Santos');
    assert.match(await page.$eval('#locator-burial-details', (el) => el.textContent), /Maria Santos.*Lot 2/);
    await page.waitForSelector(walkingRoute, { hidden: true });
    assert.match(await page.$eval('#locator-map-panel', (el) => el.textContent), /walking route to this location is not yet mapped/);
    assert.equal(await page.$$('.leaflet-container').then((maps) => maps.length), 1);
    await click('Back to overview');
    await page.waitForSelector('#locator-burial-details', { hidden: true });
    await show('Choose a result');
    await page.waitForSelector('.public-locator-boundary');
    await page.setViewport({ width: 320, height: 680, hasTouch: true });
    await page.goto(origin + mapPath);
    await click('Edit map');
    await page.locator('::-p-xpath(//summary[normalize-space(.)="Edit gates and walkways"])').click();
    await click('Draw walkway');
    await assertDrawingControls();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await click('Cancel drawing');
    await waitForNetworkSave();

    await page.goto(origin + reviewPath);
    const reviewTab = async (label) => {
        await page.locator(`::-p-xpath(//*[@role="tab" and normalize-space(.)="${label}"])`).click();
        await page.waitForFunction((name) => document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() === name, {}, label);
    };
    const confirmReview = async (label) => {
        await page.locator(`::-p-xpath(//*[@role="alertdialog"]//button[normalize-space(.)="${label}"])`).click();
        await page.waitForSelector('[role="alertdialog"]', { hidden: true });
    };
    await page.waitForSelector('#locator-visibility-heading');
    assert.match(await page.$eval('section[aria-labelledby="locator-visibility-heading"]', (el) => el.textContent), /Hidden from public/);
    assert.equal(await page.$(`a[href="${locatorPath}"]`), null);
    await reviewTab('Map backgrounds');
    await click('Publish background');
    await confirmReview('Publish background');
    await page.waitForFunction(() => document.querySelector('[role="tabpanel"][data-state="active"]')?.textContent.includes('Selected for public use'));
    await reviewTab('Preview records');
    await page.locator('#locator-review-name').fill('Santos');
    await click('Search');
    const staffPreview = '#locator-staff-preview';
    const previewRecord = (name) => page.locator(`::-p-xpath(//button[@aria-controls="locator-staff-preview" and strong[normalize-space(.)="${name}"]])`).click();
    await previewRecord('Maria Santos');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'locator-staff-preview-heading');
    assert.match(await page.$eval(staffPreview, (el) => el.textContent), /Exact location not yet mapped/);
    await page.waitForSelector(staffPreview + ' .public-locator-gate', { visible: true });
    await page.waitForFunction((panel) => document.querySelector(panel + ' img.leaflet-image-layer')?.naturalWidth > 0, {}, staffPreview);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await click('Publish locator');
    await confirmReview('Publish locator');
    await page.waitForSelector(`a[href="${locatorPath}"][target="_blank"]`);
    assert.equal(new URL(page.url()).searchParams.get('q'), 'Santos');
    await click('Unpublish locator');
    await confirmReview('Cancel');
    assert.deepEqual(reviewChanges, ['PATCH', 'POST'], 'Cancelling does not change visibility');
    await click('Unpublish locator');
    await confirmReview('Unpublish locator');
    await page.waitForSelector(`a[href="${locatorPath}"]`, { hidden: true });
    assert.deepEqual(reviewChanges, ['PATCH', 'POST', 'DELETE']);

    await page.setViewport({ width: 1366, height: 850 });
    await page.goto(origin + reviewPath + '?q=Santos');
    await page.waitForSelector(staffPreview);
    assert.ok(await page.$eval(staffPreview, (preview) => {
        const results = document.querySelector('section[aria-labelledby="locator-review-search-heading"]');
        return preview.getBoundingClientRect().left > results.getBoundingClientRect().right;
    }), 'Desktop record search and preview are side by side');
    await previewRecord('Pedro Santos');
    const previewCanvas = staffPreview + ' .leaflet-container';
    await click('Show walking route');
    await page.waitForSelector(staffPreview + ' ' + walkingRoute);
    await assertWheelZoom(staffPreview);
    await click('Clear');
    await page.waitForSelector(previewCanvas, { hidden: true });
    await page.waitForFunction(() => location.search === '');
    assert.deepEqual(errors, []);
    console.log('PASS: admin and public maps, including walkways, connected routes, GPS, and wheel zoom.');
} finally {
    server.closeAllConnections();
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
}
