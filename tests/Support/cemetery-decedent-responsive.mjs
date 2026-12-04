import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer';

// Render the compiled Inertia pages with fictional records, without a database.
const build = path.resolve('public/build');
const manifest = JSON.parse(await readFile(path.join(build, 'manifest.json'), 'utf8'));
const entry = manifest['resources/js/app.tsx'];
const prefix = '/gasan-4905/cemetery/admin/decedents';
const profilePath = prefix + '/profile/record-1';
const correctionPath = prefix + '/record-1/correct';
const sitesPath = '/gasan-4905/cemetery/admin/sites';
const reportsPath = '/gasan-4905/cemetery/admin/reports';
const workspacePath = sitesPath + '/site-1';
const createPlotPath = workspacePath + '/plots/create';
const createIntermentPath = workspacePath + '/interments/create';
const assignIntermentPath = '/gasan-4905/cemetery/admin/interments/assign/ready-0';
const plotPath = workspacePath + '/plots/plot-1';
const fixedPlotEntry = createIntermentPath + '?plot_id=plot-1';
const closurePath = plotPath + '?scenario=closure';
const occupancyUpdatePath = '/api/cemetery-sites/site-1/plots/plot-1/occupancy';
const authorizationPath = '/gasan-4905/cemetery/admin/interments/fixture-closed/authorization';
const apartmentPath = workspacePath + '/plots/apartment-1';
const identityChecks = [];
let occupancyUpdate;
let historicalInterment;
let fixedPlotRemaining = 2;
let correctionPayload;
let plotRegistration;
const municipality = { id: 'fixture', name: 'Gasan', slug: 'gasan-4905', settings: null };
const options = {
    identity_status_options: [
        { value: 'identified', label: 'Identified' },
        { value: 'unidentified', label: 'Unidentified' },
    ],
    vital_record_type_options: [{ value: 'death', label: 'Death' }],
    registration_status_options: [{ value: 'verified', label: 'Verified' }],
    interment_status_options: [{ value: 'interred', label: 'Interred' }],
};
const records = ['Fixture Record', 'LongName'.repeat(12)].map((full_name, index) => ({
    id: 'record-' + index,
    full_name,
    vital_record_label: 'Death',
    registry_number: 'R-' + '1234567890'.repeat(4),
    date_of_death: '2026-01-04',
    plot_label: 'Section A / Block B / Plot 12',
    identity_status: 'identified',
    registration_status_label: 'Verified',
    registration_status_tone: 'emerald',
    interment_status: 'interred',
}));
const interment = {
    id: 'interment',
    type: 'initial',
    type_label: 'Initial',
    lifecycle_status: 'active',
    lifecycle_label: 'Active',
    interment_date: '2026-01-04',
    move_url: '/fixture-move',
    close_url: '/fixture-close',
    void_url: '/fixture-void',
    plot: {
        id: 'plot-1',
        slot_label: 'Plot 12',
        profile_url: '/fixture-plot',
        cemetery_site: { id: 'site-1', name: 'Gasan Cemetery' },
    },
};
const site = { id: 'site-1', name: 'Gasan Cemetery', status: 'active', status_label: 'Active', sections_count: 1, street_name: 'Purok 2' };
const counts = { total: 1, available: 0, occupied: 1, maintenance: 0 };
const section = { id: 'section-1', name: 'North Section', status: 'active' };
const block = { id: 'block-1', name: 'Block 1', status: 'active', counts, section };
const southSection = { ...section, id: 'section-2', name: 'South Section' };
const southBlock = { ...block, id: 'block-3', section: southSection };
const nicheBlock = { ...block, id: 'block-2', name: 'Block 2' };
const readyDecedents = ['DELA CRUZ, JUAN MIGUEL SANTOS JR.', 'DELA CRUZ, MARIA'].map((display_name, index) => ({
    id: `ready-${index}`,
    display_name,
    vital_record_label: 'Death',
    identity_status: 'identified',
    registry_number: `REG-00${index + 1}`,
    date_of_death: '2024-03-08',
    date_of_death_label: 'Mar 08, 2024',
    readiness_status_label: 'Ready',
    document_complete: true,
    pending_documents: false,
    missing_documents: [],
}));
const reportPlot = {
    plot_id: 'plot-1', plot_label: 'Plot 12', site_name: site.name, section_name: section.name, block_name: block.name,
};
const reportFixtures = new Map([
    ['leases', { component: 'Leases', row: { ...reportPlot, lease_state: 'active', lease_state_label: 'Active', leaseholder_name: 'Fixture Leaseholder' } }],
    ['plots', { component: 'Plots', row: { ...reportPlot, type_label: 'Lawn Lot', active_interments_count: 1, capacity: 1, remaining_capacity: 0 } }],
    ['missing-documents', { component: 'MissingDocuments', row: {
        decedent_id: records[1].id, decedent_name: records[1].full_name, missing_documents_label: 'Death certificate', registry_number: records[1].registry_number,
    } }],
    ['interments', { component: 'Interments', row: { ...reportPlot, ...interment, decedent_name: records[1].full_name } }],
]);
const pastInterment = {
    ...interment,
    id: 'fixture-closed',
    ended_at: '2026-02-04',
    end_type: 'exhumed',
    status_label: 'Exhumed',
    lifecycle_status: 'exhumed',
    lifecycle_label: 'Exhumed',
    end_reason: 'Family request',
    permit_reference: 'TEST-123',
};
const plot = {
    id: 'plot-1',
    name: 'Plot 12',
    slot_label: 'Plot 12',
    type: 'lawn_lot',
    type_label: 'Lawn lot',
    parent_plot_id: null,
    occupancy_mode: 'shared',
    occupancy_mode_label: 'Shared',
    status: 'occupied',
    status_label: 'Occupied',
    status_tone: 'emerald',
    block,
    capacity: 2,
    area_sqm: '3.00',
    available_capacity: 1,
    active_interments_count: 1,
    occupancy_label: '1 / 2',
    can_accept_more: true,
    can_delete: false,
    active_lease: {
        leaseholder_name: 'Fixture Leaseholder',
        lease_start: '2026-01-01',
        leaseholder_address: 'LongAddress'.repeat(12),
    },
    current_interments: [{ ...interment, decedent_name: 'Fixture Occupant', decedent_profile_url: profilePath, notes: 'Near the main pathway.' }],
    interment_history: [
        {
            ...pastInterment,
            decedent_name: 'Fixture Former Occupant',
            decedent_profile_url: profilePath,
        },
    ],
    child_niches: [],
    audit_timeline: [{ id: 1, event: 'created', created_at: '2026-01-01' }],
};
const closurePlot = {
    ...plot,
    current_interments: [
        ...plot.current_interments,
        {
            ...plot.current_interments[0],
            id: 'second-interment',
            decedent_name: 'Second Occupant',
            close_url: '/fixture-close-2',
            interment_date: '2026-02-05',
        },
    ],
};
const intermentPlots = [
    { ...plot, level: null, row: null },
    { ...plot, id: 'plot-2', level: 1, row: 'R1', name: 'Apartment B-F1-R1-N12', slot_label: 'Apartment B - A-12', type: 'apartment_niche', type_label: 'Apartment Niche', active_lease: null, block: nicheBlock },
    { ...plot, id: 'plot-3', level: null, row: null, block: southBlock },
];
const apartment = {
    ...plot,
    id: 'apartment-1',
    name: 'North Apartment',
    slot_label: 'North Apartment',
    type: 'apartment_niche',
    type_label: 'Apartment niche',
    occupancy_mode: 'slotted',
    occupancy_mode_label: 'Slotted',
    active_lease: null,
    current_interments: [],
    interment_history: [],
    child_niches: [
        {
            id: 'niche-1',
            level: 1,
            tier_label: 'A',
            row: 'R1',
            position: 'N01',
            slot_label: 'North Apartment · A-01',
            status_label: 'Available',
            occupancy_label: '0 / 1',
            profile_url: plotPath,
        },
    ],
};
const server = createServer(async (request, response) => {
    try {
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname === '/api/decedents/registration-check' && request.method === 'POST') {
            let body = '';
            for await (const part of request) body += part;
            const identity = JSON.parse(body);
            identityChecks.push({ identity, municipality: request.headers['x-municipality-slug'] });
            response.setHeader('Content-Type', 'application/json');
            const candidates = identity.first_name === 'Juan Miguel'
                ? [{
                    id: 'record-1',
                    full_name: 'JUAN MIGUEL DELA CRUZ',
                    registration_status: 'Verified',
                    date_of_birth: null,
                    date_of_death: '2024-03-08',
                    same_birth_date: false,
                    same_death_date: identity.date_of_death === '2024-03-08',
                    current_burial: { site: site.name, section: 'Section A', block: 'General', plot: 'Apartment A · A-01' },
                }, {
                    id: 'record-2',
                    full_name: 'JUAN MIGUEL DE LEON DELA CRUZ JR',
                    registration_status: 'Draft',
                    date_of_birth: null,
                    date_of_death: null,
                    same_birth_date: false,
                    same_death_date: false,
                    current_burial: null,
                }]
                : [];
            return response.end(JSON.stringify({ candidates, more: false }));
        }
        if (url.pathname === authorizationPath) {
            response.setHeader('Content-Type', 'application/json');
            return response.end(
                JSON.stringify({
                    data: {
                        request_type: 'Exhumation',
                        requester_name: 'Fixture Requester',
                        requester_relationship: 'Child',
                        leaseholder_name: 'Fixture Leaseholder',
                        requester_is_leaseholder: false,
                        consent_confirmed: true,
                        consent_method: 'Written Authorization',
                        consent_reference: 'SIGNED LETTER',
                        evidence: { name: 'signed-letter.pdf', url: authorizationPath + '/evidence' },
                    },
                }),
            );
        }
        if (url.pathname === '/api/cemetery-sites/site-1/plots' && request.method === 'POST') {
            let body = '';
            for await (const chunk of request) body += chunk;
            plotRegistration = { payload: JSON.parse(body), municipality: request.headers['x-municipality-slug'] };
            response.writeHead(303, { Location: workspacePath });
            return response.end();
        }
        if (url.pathname === '/api/decedents/record-1/correct' && request.method === 'POST') {
            const chunks = [];
            for await (const chunk of request) chunks.push(chunk);
            correctionPayload = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': request.headers['content-type'] } }).formData();
            response.writeHead(303, { Location: profilePath });
            return response.end();
        }
        if (url.pathname === '/api/interments/store' && request.method === 'POST') {
            let body = '';
            for await (const chunk of request) body += chunk;
            historicalInterment = JSON.parse(body);
            if (historicalInterment.record_another) fixedPlotRemaining--;
            response.writeHead(303, { Location: historicalInterment.record_another && fixedPlotRemaining > 0 ? fixedPlotEntry : plotPath });
            return response.end();
        }
        if (url.pathname === occupancyUpdatePath && request.method === 'PATCH') {
            let body = '';
            for await (const chunk of request) body += chunk;
            occupancyUpdate = JSON.parse(body);
            response.writeHead(303, { Location: plotPath });
            return response.end();
        }
        if (url.pathname === '/fixture-close' && request.method === 'POST') {
            for await (const _ of request) {
                // Consume the multipart request before redirecting to the updated profile.
            }
            closurePlot.current_interments.shift();
            response.writeHead(303, { Location: closurePath });
            return response.end();
        }
        if (url.pathname.startsWith('/build/')) {
            const file = path.resolve(build, url.pathname.slice('/build/'.length));
            assert.ok(file.startsWith(build + path.sep));
            const body = await readFile(file);
            response.setHeader(
                'Content-Type',
                file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'application/octet-stream',
            );
            return response.end(body);
        }
        if (url.pathname.startsWith('/api/gmitp-001-psgc/municipalities/')) {
            response.setHeader('Content-Type', 'application/json');
            return response.end(JSON.stringify([{ id: 1, name: 'Gasan', is_city: false }]));
        }
        const report = url.pathname.startsWith(reportsPath + '/') ? reportFixtures.get(url.pathname.slice(reportsPath.length + 1)) : undefined;
        const reportPage = url.pathname === reportsPath ? 'Index' : report?.component;
        if (!reportPage && ![prefix, prefix + '/register', profilePath, correctionPath, sitesPath, workspacePath, plotPath, createPlotPath, apartmentPath, createIntermentPath, assignIntermentPath].includes(url.pathname)) {
            response.writeHead(204);
            return response.end();
        }
        const register = url.pathname.endsWith('/register');
        const profile = url.pathname === profilePath;
        const correct = url.pathname === correctionPath;
        const listSites = url.pathname === sitesPath;
        const workspace = url.pathname === workspacePath;
        const createPlot = url.pathname === createPlotPath;
        const createInterment = url.pathname === createIntermentPath;
        const fixedPlot = url.searchParams.get('plot_id') === 'plot-1'
            ? { ...intermentPlots[0], capacity: 3, available_capacity: fixedPlotRemaining, occupancy_label: `${3 - fixedPlotRemaining} / 3` }
            : null;
        const intermentSections = url.searchParams.has('one-section') ? [section] : [section, southSection];
        const selectedSectionId = url.searchParams.get('section_id') ?? (intermentSections.length === 1 ? section.id : null);
        const assignInterment = url.pathname === assignIntermentPath;
        const plotProfile = url.pathname === plotPath || url.pathname === apartmentPath;
        const visitPage = Number(url.searchParams.get('page') ?? 1);
        const registrySearch = url.searchParams.get('search');
        const registrySummary = registrySearch ? { total: 0, awaiting_plot: 0, interred: 0 } : { total: 112, awaiting_plot: 28, interred: 81 };
        const reportScope = url.searchParams.get('scope') ?? 'assignable';
        const reportTotal = reportScope === 'containers' ? 0 : 1;
        const page = {
            component:
                'Cemetery/Admin/' +
                (reportPage
                    ? 'Reports/' + reportPage
                    : createPlot
                    ? 'Plots/Create/CreatePlot'
                    : plotProfile
                    ? 'Plots/Profile/PlotProfile'
                    : listSites
                      ? 'Site/List/ListCemeterySites'
                      : workspace
                        ? 'Site/Workspace/CemeterySiteWorkspace'
                        : createInterment
                          ? 'Interments/Create/CreateSiteInterment'
                          : assignInterment
                            ? 'Interments/Assign/AssignDecedent'
                            : 'Decedents/' + (register ? 'Register/RegisterDecedents' : profile ? 'Profile/DecedentProfile' : correct ? 'Correct/CorrectDecedent' : 'List/ListDecedents')),
            props: {
                municipality,
                currentMunicipality: municipality,
                auth: { user: { id: 'staff', name: 'Fixture Staff' }, roles: { isAdmin: true }, permissions: ['cemetery.access'] },
                flash: {},
                errors: {},
                ...options,
                vital_record_options: options.vital_record_type_options,
                summary: registrySummary,
                decedents: {
                    data: registrySearch ? [] : records,
                    meta: { current_page: visitPage, last_page: registrySearch ? 1 : 12, per_page: 10, total: registrySummary.total },
                },
                filters: { per_page: 10, search: registrySearch },
                ...(report && {
                    filters: { per_page: 25, scope: reportScope, lifecycle_status: 'all', lease_state: 'all', expiring_within_days: 90 },
                    filter_options: { sites: [], sections: [], blocks: [] },
                    type_options: [], status_options: [], occupancy_mode_options: [], document_type_options: [], end_type_options: [],
                    lease_state_options: [{ value: 'all', label: 'All lease states' }],
                    lifecycle_status_options: [{ value: 'all', label: 'All lifecycle states' }],
                    scope_options: [{ value: 'assignable', label: 'Assignable Plots' }, { value: 'containers', label: 'Apartment Containers' }],
                    rows: { data: reportTotal ? [report.row] : [], meta: { from: 1, to: reportTotal, total: reportTotal, last_page: 1 } },
                    summary: { ...counts, total: reportTotal, expired: 0, expiring_soon: 0, active: 1, no_active_lease: 0, interred: 1, unassigned: 0, authorized: 0, moved: 0, exhumed: 0, transferred_out: 0 },
                }),
                ...(listSites && { sites: [site] }),
                ...(createPlot && {
                    site,
                    blocks: url.searchParams.has('no-blocks') ? [] : [block, southBlock],
                    type_options: [{ value: 'lawn_lot', label: 'Lawn lot' }, { value: 'apartment_niche', label: 'Apartment Niche' }],
                }),
                ...(assignInterment && {
                    decedent: {
                        ...readyDecedents[0],
                        record_type: 'death',
                        date_of_death: readyDecedents[0].date_of_death_label,
                    },
                    sites: url.searchParams.has('empty') ? [] : [site, { ...site, id: 'site-2', name: 'Annex Cemetery', street_name: 'LongAddress'.repeat(12) }],
                }),
                ...(createInterment && {
                    site,
                    decedents: readyDecedents,
                    sections: intermentSections,
                    section_id: selectedSectionId,
                    blocks: [block, nicheBlock, southBlock].filter((block) => block.section.id === selectedSectionId),
                    target_plot: fixedPlot,
                    available_plots: fixedPlot ? [] : intermentPlots.filter((plot) => plot.block.section.id === selectedSectionId),
                    preselected_decedent_id: url.searchParams.get('decedent_id'),
                    type_options: [{ value: 'lawn_lot', label: 'Lawn lot' }, { value: 'apartment_niche', label: 'Apartment Niche' }],
                }),
                ...(plotProfile && {
                    site,
                    plot: url.pathname === apartmentPath ? apartment : url.searchParams.get('scenario') === 'closure' ? closurePlot : plot,
                    can_view_documents: !url.searchParams.has('viewer'),
                    can_manage_map: !url.searchParams.has('viewer'),
                    has_map_pin: url.searchParams.has('mapped'),
                    record_interment: url.pathname !== plotPath || url.searchParams.has('viewer') ? null : url.searchParams.has('full')
                        ? { url: null, unavailable_reason: 'This plot or niche is full.' }
                        : { url: fixedPlotEntry, unavailable_reason: null },
                    type_options: [{ value: 'lawn_lot', label: 'Lawn lot' }],
                    status_options: [],
                    occupancy_mode_options: [{ value: 'single', label: 'Single' }, { value: 'shared', label: 'Shared' }],
                }),
                ...(workspace && {
                    site,
                    layout: [{ ...section, blocks: [block] }],
                    inventory_counts: counts,
                    filters: { per_page: 15, scope: 'top_level' },
                    type_options: [],
                    status_options: [],
                    plots: {
                        data: [
                            {
                                id: 'plot-1',
                                slot_label: 'Plot 12',
                                name: 'Plot 12',
                                parent_plot_id: null,
                                block,
                                type_label: 'Lawn lot',
                                occupancy_mode: 'single',
                                occupancy_label: '1 / 1',
                                status_label: 'Occupied',
                            },
                        ],
                        meta: { total: 1, links: [] },
                    },
                    interments: {
                        data:
                            url.searchParams.get('interment_search') === 'Not a match'
                                ? []
                                : [
                                      {
                                          ...interment,
                                          decedent_id: 'record-1',
                                          decedent_name: records[1].full_name,
                                          plot_id: 'plot-1',
                                          plot_label: 'Plot 12',
                                          section_name: section.name,
                                          block_name: block.name,
                                      },
                                  ],
                        meta: { total: url.searchParams.get('interment_search') === 'Not a match' ? 0 : 1, links: [] },
                    },
                    interment_filters: {
                        search: url.searchParams.get('interment_search'),
                        section_id: url.searchParams.get('interment_section_id'),
                        block_id: url.searchParams.get('interment_block_id'),
                        unmapped_only: url.searchParams.get('interment_unmapped_only') === '1',
                    },
                }),
                ...((profile || correct) && {
                    abilities: { manage: true, correct: true, view_documents: !url.searchParams.has('viewer') },
                    document_type_options: [{ value: 'death_certificate', label: 'Death certificate' }],
                    decedent: {
                        data: {
                            ...records[1],
                            date_of_birth: url.searchParams.has('birth-unknown') ? null : '1951-09-01',
                            version: 1,
                            has_legal_name: true,
                            last_name: records[1].full_name,
                            first_name: 'Fixture',
                            registration_status: 'verified',
                            vital_record_type: 'death',
                            interment,
                            interment_history: [interment, pastInterment],
                            interment_readiness: { registration_verified: true, document_complete: true, requirements: [], missing: [] },
                            documents: [
                                {
                                    id: 'doc',
                                    type_label: 'Death certificate',
                                    document_number: records[1].registry_number,
                                    download_url: '/fixture-document',
                                },
                            ],
                            audit_timeline: [
                                {
                                    id: 1,
                                    description: 'Record updated',
                                    changes: { registry_number: records[1].registry_number },
                                    created_at: '2026-01-04',
                                },
                            ],
                        },
                    },
                }),
            },
            url: url.pathname + url.search,
            version: null,
        };
        if (request.headers['x-inertia']) {
            const requestedProps = request.headers['x-inertia-partial-data'];
            if (createInterment && requestedProps) {
                page.props = Object.fromEntries(requestedProps.split(',').map((key) => [key, page.props[key]]));
            }
            response.writeHead(200, { 'X-Inertia': 'true', 'Content-Type': 'application/json' });
            return response.end(JSON.stringify(page));
        }
        const data = JSON.stringify(page).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">${entry.css.map((file) => `<link rel="stylesheet" href="/build/${file}">`).join('')}</head><body><div id="app" data-page='${data}'></div><script type="module" src="/build/${entry.file}"></script></body></html>`,
        );
    } catch (error) {
        response.writeHead(500);
        response.end(String(error));
    }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
const errors = [];
try {
    browser = await puppeteer.launch({ headless: true, executablePath: process.env.CEMETERY_UI_BROWSER });
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => errors.push(String(error)));
    async function assertNoOverflow(width, context) {
        const overflow = await page.$eval('.decedent-workspace, .cemetery-workspace', (workspace) => {
            const bounds = workspace.getBoundingClientRect();
            return (
                document.documentElement.scrollWidth > innerWidth + 1 ||
                workspace.scrollWidth > workspace.clientWidth + 1 ||
                [...workspace.querySelectorAll('input, textarea, button, a')].some((control) => {
                    const box = control.getBoundingClientRect();
                    return box.width > 0 && (box.left < bounds.left - 1 || box.right > bounds.right + 1);
                })
            );
        });
        assert.equal(overflow, false, `${width}px: ${context} overflows`);
    }

    await page.setViewport({ width: 390, height: 800, hasTouch: true });
    await page.goto(origin + createIntermentPath);
    const decedentPicker = '[aria-labelledby="interment-decedents"]';
    const plotPicker = '[aria-labelledby="interment-plots"]';
    const review = '[aria-labelledby="interment-review"]';
    const searchByName = '#interment-decedent-search';
    const searchByPlot = '#interment-plot-search';
    const sectionFilter = '#interment-plot-section';
    const blockFilter = '#interment-plot-block';
    const historicalMode = '#interment-historical';
    const sourceFilter = '#interment-historical-source';
    const sourceReference = '#interment-historical-reference';
    const registerSource = 'Handwritten cemetery register';
    const visibleOptions = (picker) => page.$$eval(`${picker} button[aria-pressed]`, (buttons) => buttons.map((button) => button.querySelector('p').textContent));
    const chooseFilter = async (selector, label) => {
        await page.locator(selector).click();
        await page.locator(`::-p-xpath(//*[@role="option" and normalize-space(.)="${label}"])`).click();
        await page.waitForFunction((selector, label) => {
            const control = document.querySelector(selector);
            return control?.textContent.trim() === label && !control.disabled;
        }, {}, selector, label);
    };
    await page.waitForSelector(searchByName, { visible: true });
    assert.deepEqual(await visibleOptions(plotPicker), []);
    assert.equal(await page.$(searchByPlot), null, 'Plot search waits for a section');
    assert.equal((await visibleOptions(decedentPicker)).length, 2);
    for (const name of ['Juan Miguel Santos Dela Cruz Jr', 'dela cruz,  juan miguel', 'Santos']) {
        await page.locator(searchByName).fill(name);
        assert.deepEqual(await visibleOptions(decedentPicker), [readyDecedents[0].display_name], `Name query ${name} should find the verified record`);
    }
    await page.locator(searchByName).fill('reg-002');
    assert.deepEqual(await visibleOptions(decedentPicker), [readyDecedents[1].display_name]);
    await page.locator(searchByName).fill('2024-03-08');
    assert.equal((await visibleOptions(decedentPicker)).length, 2);
    await page.locator(searchByName).fill('no such record');
    assert.deepEqual(await visibleOptions(decedentPicker), []);
    await page.waitForSelector(`${decedentPicker} a[href="${prefix}"]`, { visible: true });
    await page.locator(searchByName).fill('Juan Miguel Dela Cruz');
    await page.locator(`${decedentPicker} button[aria-pressed]`).click();
    assert.equal(await page.$eval(`${decedentPicker} button[aria-pressed]`, (button) => button.getAttribute('aria-pressed')), 'true');

    await chooseFilter(sectionFilter, 'South Section');
    assert.equal(await page.$(blockFilter), null, 'A single-block section needs no block filter');
    await page.locator(searchByPlot).fill('plot 12');
    assert.deepEqual(await visibleOptions(plotPicker), ['Plot 12']);
    assert.match(await page.$eval(`${plotPicker} button[aria-pressed]`, (button) => button.textContent), /South Section/);
    await chooseFilter(sectionFilter, 'North Section');
    await page.locator(searchByPlot).fill('north 12');
    assert.deepEqual(await visibleOptions(plotPicker), ['Plot 12', 'Apartment B - A-12']);
    await chooseFilter(blockFilter, 'Block 2');
    assert.deepEqual(await visibleOptions(plotPicker), ['Apartment B - A-12']);
    await chooseFilter(blockFilter, 'All blocks');
    await chooseFilter('#interment-plot-type', 'Apartment Niche');
    assert.deepEqual(await visibleOptions(plotPicker), ['Apartment B - A-12']);
    await page.locator(`${plotPicker} button[aria-pressed]`).click();
    assert.match(await page.$eval(review, (section) => section.textContent), /Apartment B - A-12.*North Section/);

    await page.locator(historicalMode).click();
    assert.equal(await page.$eval(`${review} button[type="submit"]`, (button) => button.disabled), true, 'Historical recording asks for a source choice');
    await chooseFilter(sourceFilter, registerSource);
    assert.equal(await page.$eval(`${review} button[type="submit"]`, (button) => button.disabled), false, 'Historical recording still allows an unknown burial date');
    await page.locator(sourceReference).fill('Section A, page 12');
    await page.$eval('.cemetery-workspace form', (form) => {
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            form.dataset.submitted = 'true';
        }, { capture: true });
    });
    for (const search of [searchByName, searchByPlot]) {
        await page.focus(search);
        await page.keyboard.press('Enter');
    }
    assert.equal(await page.$eval('.cemetery-workspace form', (form) => form.dataset.submitted), undefined, 'Enter in a search field must not save the interment');

    await chooseFilter(sectionFilter, 'South Section');
    assert.deepEqual(await visibleOptions(plotPicker), ['Plot 12'], 'Changing sections clears the old search and type filters');
    assert.equal(await page.$(`${plotPicker} button[aria-pressed="true"]`), null, 'The previous plot selection is cleared');
    assert.match(await page.$eval(review, (section) => section.textContent), /None selected/);
    assert.equal(await page.$eval(sourceFilter, (button) => button.textContent.trim()), registerSource);
    assert.equal(await page.$eval(sourceReference, (input) => input.value), 'Section A, page 12');
    assert.equal(await page.$eval(`${decedentPicker} button[aria-pressed="true"] p`, (name) => name.textContent), readyDecedents[0].display_name);
    assert.equal(await page.$eval(`${review} button[type="submit"]`, (button) => button.disabled), true);

    for (const width of [320, 390, 768, 1440]) {
        await page.setViewport({ width, height: 800, hasTouch: width < 1024 });
        await page.goto(origin + createIntermentPath + '?decedent_id=ready-0&one-section');
        await page.waitForSelector(`${decedentPicker} button[aria-pressed="true"]`, { visible: true });
        assert.equal(await page.$eval(sectionFilter, (button) => button.textContent.trim()), 'North Section');
        assert.deepEqual(await visibleOptions(plotPicker), ['Plot 12', 'Apartment B - A-12']);
        await assertNoOverflow(width, 'interment creation');
    }
    await page.goto(origin + createIntermentPath + '?decedent_id=not-eligible');
    await page.waitForSelector(searchByName, { visible: true });
    assert.match(await page.$eval(decedentPicker, (section) => section.textContent), /isn't eligible/);
    assert.equal(await page.$(`${decedentPicker} button[aria-pressed="true"]`), null);
    console.log('PASS: interment picker searches, selection review, and responsive form layout.');

    const historicalEntryPath = createIntermentPath + '?decedent_id=ready-0&one-section';
    await page.goto(origin + historicalEntryPath);
    await page.locator(searchByPlot).fill('Plot 12');
    await page.locator(`${plotPicker} button[aria-pressed]`).click();
    await page.locator(historicalMode).click();
    await chooseFilter(sourceFilter, registerSource);
    await page.locator(sourceReference).fill('Section A, page 12');
    await page.locator(`${review} button[type="submit"]`).click();
    await page.waitForFunction((key, source) => sessionStorage.getItem(key) === source, {}, `cemetery:historical-source:${site.id}`, registerSource);
    assert.equal(historicalInterment?.historical_source, 'Handwritten cemetery register - Section A, page 12');
    assert.equal(historicalInterment?.historical, true);
    assert.equal(historicalInterment?.interment_date, '');
    await page.goto(origin + historicalEntryPath);
    await page.waitForSelector(historicalMode, { visible: true });
    assert.equal(await page.$eval(historicalMode, (input) => input.checked), false);
    await page.locator(historicalMode).click();
    assert.equal(await page.$eval(sourceFilter, (button) => button.textContent.trim()), registerSource);
    assert.equal(await page.$eval(sourceReference, (input) => input.value), '');
    console.log('PASS: historical source choice is saved and reused without repeating the reference.');

    await page.setViewport({ width: 390, height: 800, hasTouch: true });
    await page.goto(origin + plotPath + '?full');
    await page.waitForFunction(() => document.body.textContent.includes('This plot or niche is full.'));
    assert.equal(await page.$(`a[href="${fixedPlotEntry}"]`), null);
    await page.goto(origin + plotPath);
    await page.locator(`a[href="${fixedPlotEntry}"]`).click();
    await page.waitForSelector(`${plotPicker} h2`, { visible: true });
    assert.equal(await page.$(sectionFilter), null);
    assert.match(await page.$eval(plotPicker, (panel) => panel.textContent), /Selected plot or niche.*Plot 12.*North Section.*Block 1/);
    await page.waitForSelector(`.cemetery-workspace header a[href="${plotPath}"]`, { visible: true });
    await page.locator(searchByName).fill('reg-001');
    await page.locator(`${decedentPicker} button[aria-pressed]`).click();
    await page.locator(historicalMode).click();
    await page.locator(sourceReference).fill('Page 12');
    await page.locator('#interment-historical-name').fill('Fixture Requester');
    await assertNoOverflow(390, 'plot profile interment entry');
    const saveAnother = `${review} button[value="another"]`;
    await page.locator(saveAnother).click();
    await page.waitForSelector(saveAnother, { hidden: true });
    assert.equal(historicalInterment?.plot_id, 'plot-1');
    assert.equal(historicalInterment?.record_another, true);
    assert.equal(historicalInterment?.historical_requester.name, 'Fixture Requester');
    assert.equal(await page.$(`${decedentPicker} button[aria-pressed="true"]`), null);
    assert.match(await page.$eval(plotPicker, (panel) => panel.textContent), /Plot 12.*2 \/ 3/);
    await page.locator(historicalMode).click();
    assert.equal(await page.$eval(sourceReference, (input) => input.value), '');
    assert.equal(await page.$eval('#interment-historical-name', (input) => input.value), '');
    console.log('PASS: plot profile starts a fixed-plot interment, and saving another clears the previous details.');

    const siteOptions = '[aria-labelledby="assignment-sites"]';
    const selectedPerson = '[aria-labelledby="assignment-decedent"]';
    const continuationPath = createIntermentPath + '?decedent_id=ready-0';
    const siteLink = `${siteOptions} a[href="${continuationPath}"]`;
    for (const width of [320, 768, 1440]) {
        await page.setViewport({ width, height: 800, hasTouch: width <= 768 });
        await page.goto(origin + assignIntermentPath);
        await page.waitForSelector(siteLink, { visible: true });
        assert.equal(await page.$eval(`${selectedPerson} p`, (name) => name.textContent), readyDecedents[0].display_name);
        assert.equal(await page.$$eval(`${siteOptions} li a`, (links) => links.length), 2);
        await assertNoOverflow(width, 'interment site selection');
    }
    await page.locator(`${siteLink} h3`).click();
    await page.waitForSelector(`${decedentPicker} button[aria-pressed="true"]`, { visible: true });
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, continuationPath);
    await page.goto(origin + assignIntermentPath + '?empty');
    await page.waitForSelector(`${siteOptions} p`, { visible: true });
    assert.equal(await page.$eval(`${siteOptions} p`, (message) => message.textContent), 'No active cemetery sites');
    console.log('PASS: responsive cemetery selection and decedent carried into the interment form.');

    const correctionSubmit = '.decedent-workspace button[type="submit"]';
    const evidenceFile = '[aria-labelledby="correction-evidence"] input[type="file"]';
    for (const width of [320, 768, 1440]) {
        await page.setViewport({ width, height: 800, hasTouch: width <= 768 });
        await page.goto(origin + correctionPath);
        await page.waitForSelector('#correction-proposed', { visible: true });
        const current = await page.$eval('#correction-current', (title) => title.textContent);
        assert.equal(current, 'Current Verified Values');
        await page.waitForSelector('header a[href="' + profilePath + '"]', { visible: true });
        await assertNoOverflow(width, 'decedent correction');
    }
    const editReason = '[aria-labelledby="correction-evidence"] textarea';
    await page.locator('::-p-aria(Civil registry number)').fill('UPDATED-REF-123');
    assert.equal(await page.$eval(correctionSubmit, (button) => button.disabled), true);
    await page.locator(editReason).fill('Updated to match the civil register.');
    assert.equal(await page.$eval(correctionSubmit, (button) => button.disabled), true);
    await page.$eval(evidenceFile, (input) => {
        const files = new DataTransfer();
        files.items.add(new File(['%PDF-1.4'], 'fixture-evidence.pdf', { type: 'application/pdf' }));
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.equal(await page.$eval(correctionSubmit, (button) => button.disabled), false);
    await page.locator(correctionSubmit).click();
    await page.waitForFunction((path) => location.pathname === path, {}, profilePath);
    assert.equal(correctionPayload.get('changes[registry_number]'), 'UPDATED-REF-123');
    assert.equal(correctionPayload.get('reason'), 'Updated to match the civil register.');
    assert.equal(correctionPayload.get('version'), '1');
    assert.equal(correctionPayload.get('evidence').name, 'fixture-evidence.pdf');
    console.log('PASS: responsive correction layout and required reason and evidence.');

    const registerPlot = '.cemetery-workspace button[type="submit"]';
    const occupancyPreview = '[aria-labelledby="new-plot-details"] [role="status"]';
    await page.goto(origin + createPlotPath + '?no-blocks');
    await page.waitForSelector('#plot-block', { visible: true });
    assert.equal(await page.$eval('#plot-block', (select) => select.disabled), true);
    assert.match(await page.$eval('[aria-labelledby="new-plot-location"] [role="status"]', (hint) => hint.textContent), /Add an active section and block/);
    for (const width of [320, 768, 1440]) {
        await page.setViewport({ width, height: 800, hasTouch: width <= 768 });
        await page.goto(origin + createPlotPath);
        await page.waitForSelector('#plot-name', { visible: true });
        assert.equal(await page.$eval(registerPlot, (button) => button.disabled), true);
        assert.match(await page.$eval(occupancyPreview, (preview) => preview.textContent), /Single occupancy/);
        await assertNoOverflow(width, 'manual plot registration');
    }
    await chooseFilter('#plot-block', 'North Section / Block 1');
    await page.locator('#plot-name').fill('a1a');
    assert.equal(await page.$eval('#plot-name', (input) => input.value), 'A1A');
    await chooseFilter('#plot-type', 'Lawn lot');
    await page.locator('#plot-capacity').fill('3');
    assert.match(await page.$eval(occupancyPreview, (preview) => preview.textContent), /Shared occupancy.*Up to 3 active burials/);
    await page.locator(registerPlot).click();
    await page.waitForFunction((path) => location.pathname === path, {}, workspacePath);
    assert.deepEqual(plotRegistration, {
        municipality: municipality.slug,
        payload: { block_id: block.id, name: 'A1A', type: 'lawn_lot', capacity: 3, area_sqm: '' },
    });
    console.log('PASS: responsive manual plot registration, occupancy preview, and exact plot code.');

    for (const width of [320, 390, 768, 1024, 1366, 1440]) {
        await page.setViewport({ width, height: 800, hasTouch: width <= 1024 });
        await page.goto(origin + prefix);
        const cardsShown = width <= 1024;
        const visibleRegistry = cardsShown ? '.decedent-registry-cards article' : '.decedent-registry-table tbody tr';
        await page.waitForSelector(visibleRegistry, { visible: true });
        assert.equal(await page.$$eval(visibleRegistry, (rows) => rows.length), records.length);
        if (cardsShown) {
            const cols = await page.$eval('.decedent-registry-cards', (grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
            const contentWidth = await page.$eval('.decedent-registry-cards', (grid) => grid.clientWidth);
            assert.equal(cols, contentWidth >= 608 ? 2 : 1, `${width}px card columns`);
        }
        await assertNoOverflow(width, 'registry');
        if (width === 390 || width === 1440) {
            const nameLink = `${visibleRegistry} a[href="${profilePath}"]`;
            const record = `${visibleRegistry}:has(a[href="${profilePath}"])`;
            assert.equal(await page.$eval(nameLink, (link) => link.textContent.trim()), records[1].full_name);
            assert.equal(await page.$$eval(`${record} a`, (links) => links.length), 1);
            if (!cardsShown) {
                assert.equal(await page.$$eval('.decedent-registry-table th', (headers) => headers.length), 7);
            }
            await page.locator(`${record} ${cardsShown ? 'dd' : 'td:last-child'}`).click();
            await page.waitForFunction((path) => location.pathname === path, {}, profilePath);

            await page.goto(origin + prefix);
            await page.waitForSelector(nameLink, { visible: true });
            await page.focus(nameLink);
            await page.keyboard.press('Enter');
            await page.waitForFunction((path) => location.pathname === path, {}, profilePath);
        }

        await page.goto(origin + prefix + '/register');
        await page.waitForSelector('.decedent-identity-check', { visible: true });
        await assertNoOverflow(width, 'identity check');
        assert.equal(await page.$('.decedent-form-actions'), null, 'Registration should start with the identity check');
        const field = (label) => `::-p-xpath(//label[normalize-space(.)="${label}"]/input)`;
        const clickRegistrationAction = (label) => page.locator(`::-p-xpath(//button[normalize-space(.)="${label}"])`).click();
        const checkUppercase = async (label, value) => {
            await page.locator(field(label)).fill(value);
            assert.deepEqual(await page.$eval(field(label), (input) => ({
                value: input.value,
                textTransform: getComputedStyle(input).textTransform,
            })), { value, textTransform: 'uppercase' });
        };
        if (width === 320 || width === 768) {
            const checksBefore = identityChecks.length;
            await page.select('.decedent-identity-check select', 'unidentified');
            await clickRegistrationAction('Continue to registration');
            await page.waitForFunction(() => [...document.querySelectorAll('h2')].some((el) => el.textContent === 'Unidentified Person Case'));
            assert.equal(identityChecks.length, checksBefore, 'An unidentified record does not need a name lookup');
        } else if (width === 390) {
            for (const [label, value] of [['First Name', 'Juan Miguel'], ['Middle Name', 'De Leon'], ['Last Name', 'Dela Cruz'], ['Suffix', 'Jr']]) {
                await checkUppercase(label, value);
            }
            await page.$eval(field('Date of Death (if known)'), (input) => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '2024-03-08');
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
            });
            await clickRegistrationAction('Check & continue');
            const warning = await page.waitForSelector('section[aria-labelledby="decedent-matches-heading"]', { visible: true });
            assert.match(await warning.evaluate((el) => el.textContent), /matching death date.*Gasan Cemetery \/ Section A \/ General \/ Apartment A · A-01/);
            assert.match(await warning.evaluate((el) => el.textContent), /No current plot assigned/);
            assert.equal(await page.$eval(`a[href="${profilePath}"]`, (link) => link.target), '_blank');
            assert.deepEqual(identityChecks.at(-1), {
                municipality: municipality.slug,
                identity: { name_kind: 'legal_name', first_name: 'Juan Miguel', last_name: 'Dela Cruz', date_of_birth: null, date_of_death: '2024-03-08' },
            });
            await assertNoOverflow(width, 'possible duplicate cards');
            const review = 'section[aria-labelledby="decedent-match-review-heading"]';
            const reviewButton = review + ' button';
            const acknowledge = review + ' input[type="checkbox"]';
            assert.equal(await page.$eval(reviewButton, (button) => button.disabled), true);
            assert.equal(await page.$eval(review, (section) => {
                const lastMatch = section.parentElement.querySelector('ul > li:last-child');
                return section.getBoundingClientRect().top - lastMatch.getBoundingClientRect().bottom >= 24;
            }), true, 'The review action should be visually separated from the match cards');
            await page.locator(acknowledge).click();
            assert.equal(await page.$eval(reviewButton, (button) => button.disabled), false);
            await clickRegistrationAction('Check & continue');
            await page.waitForSelector(reviewButton, { visible: true });
            assert.equal(await page.$eval(reviewButton, (button) => button.disabled), true, 'A new lookup requires a fresh review');
            await page.locator(acknowledge).click();
            await clickRegistrationAction('Continue with new record');
            await page.waitForSelector('.decedent-form-actions');
            assert.equal(await page.$eval(field('Middle Name'), (input) => input.value), 'De Leon');
            assert.equal(await page.$eval(field('Suffix'), (input) => input.value), 'Jr');
            assert.equal(await page.$eval(field('Date of Death'), (input) => input.value), '2024-03-08');
            assert.equal(await page.$eval(field('First Name'), (input) => input.readOnly), true);
            assert.equal(await page.$eval(field('Place of Death'), (input) => getComputedStyle(input).textTransform), 'none');
            await page.locator(field('Place of Death')).fill('Fixture address');
            await clickRegistrationAction('Back to identity check');
            assert.equal(await page.$eval(field('Last Name'), (input) => input.value), 'Dela Cruz');
            await page.locator(field('First Name')).fill('Rosa');
            await clickRegistrationAction('Check & continue');
            await page.waitForSelector('.decedent-form-actions');
            assert.equal(await page.$eval(field('Place of Death'), (input) => input.value), 'Fixture address');
            assert.equal(await page.$eval(field('First Name'), (input) => input.value), 'Rosa');
        } else if (width === 1024) {
            await page.select('.decedent-identity-check select', 'memorial_name');
            await checkUppercase('Memorial Display Name', 'Baby Rosa');
            await clickRegistrationAction('Check & continue');
            await page.waitForSelector('.decedent-form-actions');
            assert.equal(await page.$eval(field('Memorial Display Name'), (input) => input.value), 'Baby Rosa');
        } else if (width === 1366) {
            const checksBefore = identityChecks.length;
            await page.locator(field('First Name')).fill('Ana');
            assert.equal(await page.$('.decedent-identity-check button[type="button"]'), null, 'Named records must not offer a skip action');
            assert.equal(await page.$eval('.decedent-identity-check button[type="submit"]', (button) => button.disabled), true);
            assert.equal(identityChecks.length, checksBefore, 'An incomplete name cannot run the check');
            await page.locator(field('Last Name')).fill('Reyes');
            await clickRegistrationAction('Check & continue');
            await page.waitForSelector('.decedent-form-actions');
            assert.equal(await page.$eval(field('First Name'), (input) => input.value), 'Ana');
            assert.equal(identityChecks.length, checksBefore + 1, 'The registration form opens only after the check');
        } else {
            await page.locator(field('First Name')).fill('Ana');
            await page.locator(field('Last Name')).fill('Reyes');
            await clickRegistrationAction('Check & continue');
        }
        await page.waitForSelector('.decedent-form-actions', { visible: true });
        await assertNoOverflow(width, 'registration');
        assert.equal(await page.$eval('footer.decedent-form-actions', (el) => getComputedStyle(el).position), 'static');
        assert.equal(await page.$eval('footer.decedent-form-actions', (el) => el.querySelectorAll('button, a').length), 3);

        await page.goto(origin + profilePath);
        await page.waitForSelector('input[aria-label="Document file"]');
        await page.waitForSelector('a[href$="/map?plot=plot-1"]', { visible: true });
        const birthDate = '::-p-xpath(//p[normalize-space(.)="Date of Birth"]/following-sibling::p[1])';
        assert.equal(await page.$eval(birthDate, (el) => el.textContent), '1951-09-01');
        await assertNoOverflow(width, 'decedent profile');
        if (width === 390) {
            await page.goto(origin + profilePath + '?birth-unknown');
            await page.waitForSelector(birthDate, { visible: true });
            assert.equal(await page.$eval(birthDate, (el) => el.textContent), 'Not recorded');
            await assertNoOverflow(width, 'decedent profile without a birth date');
        }

        await page.goto(origin + sitesPath);
        await page.waitForSelector(`a[href="${workspacePath}"]`, { visible: true });
        await assertNoOverflow(width, 'sites list');
        await page.goto(origin + workspacePath);
        await page.waitForSelector('a[href$="/site-1/map"]', { visible: true });
        await assertNoOverflow(width, 'site layout');
        if (width <= 390) {
            for (const [name, count] of [['Section actions', 2], ['Block actions', 4]]) {
                const buttons = await page.$$eval(`[aria-label="${name}"] button`, (elements) => elements.map((element) => {
                    const { top, width, height } = element.getBoundingClientRect();
                    return { top, width, height, fits: element.scrollWidth <= element.clientWidth + 1 };
                }));
                assert.equal(buttons.length, count, name);
                assert.ok(buttons.every(({ height, fits }) => height >= 44 && fits), `${width}px: ${name} buttons fit and are easy to tap`);
                for (let index = 0; index < buttons.length; index += 2) {
                    assert.equal(buttons[index].top, buttons[index + 1].top, `${width}px: ${name} buttons align in pairs`);
                    assert.ok(Math.abs(buttons[index].width - buttons[index + 1].width) <= 1);
                }
            }
        }
        if (width === 320 || width === 768) {
            await page.setViewport({ width, height: width === 320 ? 568 : 420, hasTouch: true });
            for (const label of ['Generate Plots', 'Generate Apartment Niches']) {
                await page.locator(`::-p-xpath(//button[normalize-space(.)="${label}"])`).click();
                await page.waitForSelector('[role="dialog"] [data-slot="plot-generator-fields"]', { visible: true });
                await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[role="dialog"]')).opacity) === 1);
                if (label === 'Generate Apartment Niches') {
                    const previewHas = (code) =>
                        page.waitForFunction(
                            (code) => document.querySelector('[role="dialog"]').textContent.includes('APARTMENT A · ' + code),
                            {},
                            code,
                        );
                    await previewHas('A-1');
                    await page.locator('[aria-label="Apartment layout"]').click();
                    await page.locator('::-p-xpath(//*[@role="option" and normalize-space(.)="Multiple rows per tier"])').click();
                    await previewHas('A-R1-N1');
                    await previewHas('A-R2-N1');
                }
                const layout = await page.$eval('[role="dialog"]', (dialog) => {
                    const fields = dialog.querySelector('[data-slot="plot-generator-fields"]');
                    const bounds = dialog.getBoundingClientRect();
                    const action = dialog.querySelector('button[type="submit"]');
                    const start = action.getBoundingClientRect().top;
                    fields.scrollTop = fields.scrollHeight;
                    return {
                        fits: bounds.top >= 0 && bounds.bottom <= innerHeight && bounds.left >= 0 && bounds.right <= innerWidth,
                        scrolls: fields.scrollTop > 0,
                        actionStaysPut: start === action.getBoundingClientRect().top && action.getBoundingClientRect().bottom <= innerHeight,
                        noHorizontalOverflow: fields.scrollWidth <= fields.clientWidth + 1,
                    };
                });
                assert.deepEqual(layout, { fits: true, scrolls: true, actionStaysPut: true, noHorizontalOverflow: true }, `${width}px: ${label}`);
                await page.locator('::-p-xpath(//*[@role="dialog"]//button[normalize-space(.)="Cancel"])').click();
                await page.waitForSelector('[role="dialog"]', { hidden: true });
            }
            await page.setViewport({ width, height: 800, hasTouch: true });
        }
        for (const tab of ['Overview', 'Plots', 'Interments']) {
            await page.locator(`::-p-xpath(//*[@role="tab" and normalize-space(.)="${tab}"])`).click();
            await page.waitForSelector('[role="tabpanel"][data-state="active"]', { visible: true });
            if (tab !== 'Overview') {
                const visibleRecord = width <= 1024 ? 'article' : 'tbody tr';
                await page.waitForSelector(`[role="tabpanel"][data-state="active"] ${visibleRecord}`, { visible: true });
            }
            await assertNoOverflow(width, `site ${tab.toLowerCase()} tab`);
        }

        if (width === 390) {
            const form = 'form[aria-label="Filter active interments"]';
            const [sectionFilter, blockFilter] = await page.$$(form + ' select');
            assert.equal(await blockFilter.evaluate((select) => select.disabled), true);
            await sectionFilter.select(section.id);
            await page.waitForFunction((selector) => !!document.querySelector(selector + ' select:nth-of-type(1) option[value="block-1"]'), {}, form);
            await blockFilter.select(block.id);
            await page.waitForFunction(() => new URLSearchParams(location.search).get('interment_block_id') === 'block-1');
            await page.locator(form + ' input[type="checkbox"]').click();
            await page.waitForFunction(() => new URLSearchParams(location.search).get('interment_unmapped_only') === '1');
            await page.locator(form + ' input[type="search"]').fill('Not a match');
            await page.locator(form + ' button[type="submit"]').click();
            await page.waitForFunction(() => document.body.textContent.includes('No active interments match your search and filters.'));
            await page.locator('::-p-xpath(//button[normalize-space(.)="Clear filters"])').click();
            await page.waitForSelector('[role="tabpanel"][data-state="active"] article a[href="' + plotPath + '"]', { visible: true });
            assert.equal(new URL(page.url()).search, '?tab=interments');
        }

        if (width === 390 || width === 1440) {
            const activeTab = '[role="tabpanel"][data-state="active"]';
            const intermentRow = cardsShown ? 'article' : 'tbody tr';
            await page.locator(`${activeTab} ${intermentRow} a[href="${profilePath}"]`).click();
            await page.waitForFunction((path) => location.pathname === path, {}, profilePath);

            await page.goto(origin + workspacePath + '?tab=interments');
            const plotCell = cardsShown ? 'article dd' : 'tbody tr td:nth-child(3)';
            await page.locator(`${activeTab} ${plotCell}`).click();
            await page.waitForFunction((path) => location.pathname === path, {}, plotPath);

            await page.goto(origin + workspacePath);
            const plotsTab = '::-p-xpath(//*[@role="tab" and normalize-space(.)="Plots"])';
            const record = '[role="tabpanel"][data-state="active"] ' + (cardsShown ? 'article dd' : 'tbody tr td:nth-child(2)');
            await page.locator(plotsTab).click();
            await page.$eval(record, (cell) => {
                const control = document.createElement('button');
                control.type = 'button';
                control.textContent = 'Fixture row action';
                control.addEventListener('click', () => (control.textContent = 'Row action clicked'));
                cell.append(control);
                control.click();
                if (control.textContent !== 'Row action clicked') throw new Error('Embedded row action did not receive the click');
                control.remove();
            });
            assert.equal(new URL(page.url()).pathname, workspacePath);
            await page.locator(record).click();
            await page.waitForFunction((path) => location.pathname === path, {}, plotPath);

            await page.goto(origin + workspacePath);
            await page.locator(plotsTab).click();
            const link = '[role="tabpanel"][data-state="active"] ' + (cardsShown ? 'article' : 'tbody') + ` a[href="${plotPath}"]`;
            const plotLink = await page.waitForSelector(link, { visible: true });
            await plotLink.press('Enter');
            await page.waitForFunction((path) => location.pathname === path, {}, plotPath);
        } else {
            await page.goto(origin + plotPath);
        }
        const mapPlot = await page.waitForSelector('a[href$="/map?plot=plot-1&mode=edit-pin"]', { visible: true });
        assert.equal(await mapPlot.evaluate((link) => link.textContent.trim()), 'Map this plot');
        const profilePresentation = await page.$eval('.cemetery-workspace', (el) => {
            const visible = (selector) => [...el.querySelectorAll(selector)].filter((node) => node.getClientRects().length > 0).length;
            return { cards: visible('article'), tables: visible('table') };
        });
        assert.deepEqual(profilePresentation, cardsShown ? { cards: 2, tables: 0 } : { cards: 0, tables: 2 }, `${width}px plot layout`);
        await assertNoOverflow(width, 'plot profile');

        if (width === 320 || width === 768) {
            await page.locator('::-p-xpath(//button[normalize-space(.)="Interment actions" and ancestor::article])').click();
            await page.waitForSelector('[role="menu"] a[href="/fixture-move"]', { visible: true });
            await page.keyboard.press('Escape');
            await page.waitForSelector('[role="menu"]', { hidden: true });
            await page.setViewport({ width, height: 420, hasTouch: true });
            await page.locator('::-p-xpath(//button[normalize-space(.)="Edit Lease"])').click();
            await page.waitForSelector('[role="dialog"]', { visible: true });
            assert.equal(
                await page.$eval('[role="dialog"]', (dialog) => {
                    const { top, bottom } = dialog.getBoundingClientRect();
                    dialog.scrollTop = dialog.scrollHeight;
                    const save = dialog.querySelector('button[type="submit"]').getBoundingClientRect();
                    return top >= 0 && bottom <= innerHeight && dialog.scrollTop > 0 && save.top >= top && save.bottom <= bottom + 1;
                }),
                true,
                `${width}px lease dialog scrolls to Save`,
            );
            await page.locator('::-p-xpath(//*[@role="dialog"]//button[normalize-space(.)="Cancel"])').click();
            await page.waitForSelector('[role="dialog"]', { hidden: true });
        }

        await page.goto(origin + apartmentPath);
        await page.waitForSelector(`a[href="${plotPath}"]`, { visible: true });
        const mapApartment = await page.waitForSelector('a[href$="/map?plot=apartment-1&mode=edit-pin"]', { visible: true });
        assert.equal(await mapApartment.evaluate((link) => link.textContent.trim()), 'Map apartment');
        await assertNoOverflow(width, 'apartment profile');
        if (width === 390) {
            await page.locator('::-p-xpath(//button[normalize-space(.)="Add Niche Slots"])').click();
            const hasCode = (code) =>
                page.waitForFunction((code) => document.querySelector('[role="dialog"]')?.textContent.includes(' · ' + code), {}, code);
            await hasCode('A-02');
            await page.locator('input[aria-label="Starting tier level"]').fill('2');
            await hasCode('B-01');
            await page.locator('input[aria-label="Starting niche number"]').fill('8');
            await hasCode('B-08');
            await page.locator('[role="dialog"] input[type="checkbox"]').click();
            await hasCode('B-R2-N01');
            await page.keyboard.press('Escape');
        }
    }

    await page.setViewport({ width: 390, height: 800, hasTouch: true });
    await page.goto(origin + plotPath + '?mapped');
    await page.waitForSelector('::-p-xpath(//a[normalize-space(.)="Edit plot pin"])', { visible: true });
    await page.goto(origin + apartmentPath + '?mapped');
    await page.waitForSelector('::-p-xpath(//a[normalize-space(.)="Edit apartment pin"])', { visible: true });
    await page.goto(origin + plotPath + '?mapped&viewer');
    await page.waitForSelector('a[href$="/map?plot=plot-1"]', { visible: true });

    await page.goto(origin + prefix);
    const summaryCards = '[aria-label="Registry summary"]';
    const readSummary = () => page.$eval(summaryCards, (el) => Array.from(el.firstElementChild.children, (card) => card.lastElementChild.textContent));
    await page.waitForSelector(summaryCards, { visible: true });
    assert.deepEqual(await readSummary(), ['112', '28', '81']);
    await page.locator('::-p-xpath(//button[normalize-space(.)="Next"])').click();
    await page.waitForFunction(() => new URLSearchParams(location.search).get('page') === '2');
    assert.deepEqual(await readSummary(), ['112', '28', '81']);
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    await page.locator('input[type="search"]').fill('No match');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => new URLSearchParams(location.search).get('search') === 'No match');
    await page.waitForFunction(() => document.querySelector('.decedent-registry-cards h2')?.textContent === 'No matching decedent records');
    assert.deepEqual(await readSummary(), ['0', '0', '0']);

    await page.setViewport({ width: 390, height: 800, hasTouch: true });
    await page.goto(origin + plotPath);
    await page.locator('::-p-xpath(//button[normalize-space(.)="Manage Plot"])').click();
    await page.locator('::-p-xpath(//button[normalize-space(.)="Change Occupancy"])').click();
    await page.locator('#plot-capacity').fill('10');
    await chooseFilter('#plot-occupancy-mode', 'Single');
    assert.deepEqual(await page.$eval('#plot-capacity', (input) => [input.value, input.readOnly]), ['1', true]);
    await chooseFilter('#plot-occupancy-mode', 'Shared');
    assert.deepEqual(await page.$eval('#plot-capacity', (input) => [input.value, input.readOnly]), ['10', false]);
    await chooseFilter('#plot-occupancy-mode', 'Single');
    await page.waitForSelector('label[for="occupancy-reason"]', { visible: true });
    assert.match(await page.$eval('label[for="occupancy-reason"]', (label) => label.textContent), /optional/);
    await page.locator('[role="dialog"] button[type="submit"]').click();
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    assert.equal(occupancyUpdate?.capacity, 1);
    assert.equal(occupancyUpdate?.occupancy_mode, 'single');
    assert.equal(occupancyUpdate?.reason, '');
    console.log('PASS: Single occupancy displays and submits capacity one without a required reason.');

    await page.goto(origin + closurePath);
    const openClosure = async (name) => {
        await page.locator(`::-p-xpath(//article[.//a[normalize-space(.)="${name}"]]//button[normalize-space(.)="Interment actions"])`).click();
        await page.locator('::-p-xpath(//*[@role="menuitem" and normalize-space(.)="Exhume / Transfer"])').click();
        await page.waitForSelector('[role="dialog"]', { visible: true });
    };
    const snapshotClosure = () =>
        page.$eval('[role="dialog"]', (dialog) => ({
            context: [...dialog.querySelectorAll('dl dd')].map((field) => field.textContent),
            outcome: dialog.querySelector('#close-outcome').textContent,
            earliestDate: dialog.querySelector('#ended-date').min,
            reason: dialog.querySelector('#close-reason').value,
            permit: dialog.querySelector('#permit-reference').value,
            requester: dialog.querySelector('#close-requester-name').value,
            isLeaseholder: dialog.querySelector('input[type="checkbox"]').checked,
            submitDisabled: dialog.querySelector('button[type="submit"]').disabled,
        }));
    const blankClosure = {
        outcome: 'Select an outcome',
        reason: '',
        permit: '',
        requester: '',
        isLeaseholder: false,
        submitDisabled: true,
    };

    await openClosure('Fixture Occupant');
    assert.deepEqual(await snapshotClosure(), {
        ...blankClosure,
        context: ['Fixture Occupant', 'North Section / Block 1 / Plot 12'],
        earliestDate: '2026-01-04',
    });
    await page.locator('#close-outcome').click();
    await page.locator('::-p-xpath(//*[@role="option" and normalize-space(.)="Exhumed"])').click();
    await page.locator('#close-reason').fill('First closure only');
    await page.locator('#permit-reference').fill('FIRST-PERMIT');
    await page.locator('#close-requester-name').fill('Fixture Leaseholder');
    await page.locator('#close-requester-relationship').fill('Requester');
    await page.locator('::-p-xpath(//label[contains(., "The requesting party is the current plot leaseholder")]/input)').click();
    await page.locator('[role="dialog"] button[type="submit"]').click();
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    await page.waitForFunction(() => !document.querySelector('.cemetery-workspace')?.textContent.includes('Fixture Occupant'));
    await openClosure('Second Occupant');
    assert.deepEqual(await snapshotClosure(), {
        ...blankClosure,
        context: ['Second Occupant', 'North Section / Block 1 / Plot 12'],
        earliestDate: '2026-02-05',
    });

    for (const path of [plotPath, profilePath]) {
        await page.goto(origin + path);
        const button = path === plotPath ? '//article//button' : '//button';
        await page.locator(`::-p-xpath(${button}[normalize-space(.)="View Authorization"])`).click();
        const authorization = '[role="dialog"] section[aria-label="Authorization evidence"]';
        await page.waitForSelector(authorization, { visible: true });
        assert.match(await page.$eval('[role="dialog"]', (dialog) => dialog.textContent), /Fixture Requester.*Written Authorization.*SIGNED LETTER/);
        const links = await page.$$eval(authorization + ' a', (elements) => elements.map((a) => a.getAttribute('href')));
        assert.deepEqual(links, [authorizationPath + '/evidence', authorizationPath + '/evidence?download=1']);
        await page.goto(origin + path + '?viewer');
        await page.waitForFunction(() => document.querySelector('main')?.textContent.includes('Exhumed'));
        assert.equal(await page.$('::-p-xpath(//button[normalize-space(.)="View Authorization"])'), null);
    }
    console.log('PASS: permission-aware closure authorization on Decedent and Plot profiles.');

    for (const width of [320, 768, 1440]) {
        await page.setViewport({ width, height: 850 });
        await page.goto(origin + reportsPath);
        await page.waitForSelector('.cemetery-workspace-title', { visible: true });
        assert.equal(await page.$$eval('section[aria-label="Available reports"] a', (links) => links.length), 4);
        await assertNoOverflow(width, 'reports index');

        for (const name of reportFixtures.keys()) {
            const report = `${reportsPath}/${name}`;
            await page.goto(origin + report);
            const records = 'ul[aria-label="Report records"]';
            const shown = width === 1440 ? '.cemetery-workspace table' : records;
            const hidden = width === 1440 ? records : '.cemetery-workspace table';
            await page.waitForSelector(shown, { visible: true });
            assert.equal(await page.$eval(hidden, (el) => el.getClientRects().length), 0);
            assert.match(await page.$eval(shown, (el) => el.textContent), /Plot 12|LongName/);
            const exportLink = `a[href^="${report}/export?"]`;
            assert.equal(await page.$eval(exportLink, (link) => link.textContent.trim()), 'Export Excel');
            await assertNoOverflow(width, `${name} report`);
        }
    }

    await page.setViewport({ width: 390, height: 850 });
    await page.goto(origin + reportsPath + '/plots');
    const scope = 'form select:has(option[value="containers"])';
    const plotExport = `a[href^="${reportsPath}/plots/export?"]`;
    await page.waitForSelector(scope, { visible: true });
    await page.select(scope, 'containers');
    assert.equal(await page.$eval(plotExport, (link) => new URL(link.href).searchParams.get('scope')), 'assignable');
    await page.locator('::-p-xpath(//button[normalize-space(.)="Apply Filters"])').click();
    await page.waitForFunction(() => document.querySelector('.cemetery-workspace')?.textContent.includes('No plot inventory records'));
    assert.equal(await page.$eval(plotExport, (link) => new URL(link.href).searchParams.get('scope')), 'containers');
    await page.locator('::-p-xpath(//button[normalize-space(.)="Clear" and ancestor::form])').click();
    await page.waitForSelector('ul[aria-label="Report records"]', { visible: true });
    assert.equal(await page.$eval(scope, (select) => select.value), 'assignable');
    assert.equal(await page.$eval(plotExport, (link) => new URL(link.href).searchParams.get('scope')), 'assignable');
    console.log('PASS: cemetery report layouts, applied Excel filters, and filter reset.');

    assert.deepEqual(errors, []);
    console.log('PASS: responsive cemetery pages and dialogs, search and pagination, and fresh closure details between occupants on a shared plot.');
} finally {
    server.closeAllConnections();
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
}
