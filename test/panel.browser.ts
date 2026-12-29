import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {after, before, test} from 'node:test';
import JSZip from '@turbowarp/jszip';
import {chromium, type Browser} from '@playwright/test';
import {build} from 'esbuild';
import {helloProject} from './project.ts';

const entry = `
import {mountServerCompiler} from './dist/index.js';
window.shown = [];
window.keys = 0;
document.addEventListener('keydown', () => {window.keys++;});
window.start = project => {
    const targets = project.targets.map((target, index) => ({id: 'target-' + index, isStage: target.isStage, isOriginal: true,
        getName: () => target.name, blocks: {getBlock: id => target.blocks[id]}}));
    mountServerCompiler(document.querySelector('main'), {locale: 'ja', title: 'Hello',
        vm: {toJSON: () => JSON.stringify(project), runtime: {targets, on() {}, removeListener() {}}},
        showBlock: place => window.shown.push(place)});
};`;

let browser: Browser;
let origin: string;
let close: () => void;
/** What the page loaded, in order. */
const requests: string[] = [];

before(async () => {
    const {outputFiles} = await build({stdin: {contents: entry, resolveDir: '.', sourcefile: 'entry.js'}, bundle: true,
        splitting: true, format: 'esm', platform: 'browser', outdir: '/out', write: false, logLevel: 'error'});
    const files = new Map(outputFiles.map(({path, contents}) => [path.replace('/out', ''), contents]));
    const css = await readFile('src/styles.css', 'utf8');
    const page = `<!doctype html><meta charset="utf-8"><style>body{margin:0}main{height:100vh;width:360px}${css}</style><main></main>` +
        '<script type="module" src="/stdin.js"></script>';
    const server = createServer(({url = '/'}, response) => {
        const file = files.get(url);
        requests.push(url);
        response.writeHead(url === '/' || file ? 200 : 404, {'content-type': file ? 'text/javascript' : 'text/html'});
        response.end(file ?? (url === '/' ? page : ''));
    });
    await new Promise<void>(resolve => {server.listen(0, '127.0.0.1', resolve);});
    // Web Crypto needs a secure context, which localhost is.
    origin = `http://localhost:${(server.address() as AddressInfo).port}/`;
    close = () => {server.close();};
    browser = await chromium.launch(process.env.CHROMIUM ? {executablePath: process.env.CHROMIUM} : {});
});
after(async () => {
    await browser?.close();
    close?.();
});

async function open(project: object) {
    const page = await browser.newPage({viewport: {width: 360, height: 700}});
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.waitForFunction('window.start');
    await page.evaluate(value => (window as unknown as {start(project: object): void}).start(value), project);
    return {page, errors};
}

test('converts with the keyboard and saves a ZIP with one folder', async () => {
    const {page, errors} = await open(helloProject());
    const before = requests.length;
    await page.getByLabel('アプリの名前').fill('hello-app');
    await page.keyboard.press('Enter');
    await page.getByText('変換できました。').waitFor();
    assert.ok(requests.length > before, 'the compiler is loaded on the first conversion');
    assert.equal(await page.evaluate('window.keys'), 0, 'typing does not reach the shortcuts of the editor');

    const saving = page.waitForEvent('download');
    await page.getByRole('button', {name: 'ZIP で保存'}).click();
    const download = await saving;
    assert.equal(download.suggestedFilename(), 'hello-app.zip');
    const archive = await JSZip.loadAsync(await readFile(await download.path()));
    const names = Object.values(archive.files).filter(({dir}) => !dir).map(({name}) => name);
    const listed = await page.getByLabel('ファイル', {exact: true}).locator('option').allTextContents();
    assert.deepEqual(names.sort(), listed.map(path => `hello-app/${path}`).sort());
    assert.equal(JSON.parse(await archive.file('hello-app/package.json')!.async('string')).name, 'hello-app');
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'it fits a narrow drawer');
    assert.deepEqual(errors, []);
});

test('a problem leads to its block', async () => {
    const {page, errors} = await open(helloProject('mouse'));
    await page.getByRole('button', {name: '変換する'}).click();
    await page.getByRole('button', {name: 'ブロックを表示'}).click();
    assert.deepEqual(await page.evaluate('window.shown'), [{targetId: 'target-1', blockId: 'mouse'}]);
    assert.deepEqual(errors, []);
});
