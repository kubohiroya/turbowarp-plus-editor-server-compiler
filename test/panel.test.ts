import assert from 'node:assert/strict';
import {afterEach, test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {parse} from 'yaml';
import {defaultAppName, mountServerCompiler, serverCompilerTitle, type BlockPlace} from '../src/index.ts';
import {compilerPackage, publishWorkflow, repositoryPage} from '../src/publish.ts';
import {fakeVM, helloProject, KVS, tryProject, type Project} from './project.ts';

const cleanups: Array<() => void> = [];
afterEach(() => {for (const cleanup of cleanups.splice(0)) cleanup();});

function open(project: Project, options: {locale?: string; title?: string; showBlock?: boolean} = {}) {
    const {document} = new JSDOM('<main></main>').window;
    const main = document.querySelector('main')!;
    const fake = fakeVM(project);
    const shown: BlockPlace[] = [];
    const {locale = 'ja', title, showBlock = true} = options;
    const panel = mountServerCompiler(main, {vm: fake.vm, locale, title,
        ...(showBlock ? {showBlock: (place: BlockPlace) => {shown.push(place);}} : {})});
    cleanups.push(() => panel.dispose());
    const query = (selector: string) => main.querySelector<HTMLElement>(selector);
    const button = (label: string) => [...main.querySelectorAll('button')].find(item => item.textContent === label);
    const input = main.querySelector('input')!, select = () => main.querySelector('select');
    return {...fake, main, panel, shown, query, button, input, select,
        status: () => query('.tw-server-compiler__status')!.textContent,
        stale: () => query('.tw-server-compiler__stale')!.textContent};
}

test('converts the open project and shows its files', async () => {
    const view = open(helloProject(), {title: 'Message Board!'});
    assert.equal(view.input.value, 'message-board');
    await view.panel.convert();
    assert.equal(view.status(), '変換できました。');
    const files = [...view.select()!.options].map(({value}) => value);
    assert.ok(files.some(path => path.startsWith('wrangler')), files.join());
    assert.match(view.query('pre')!.textContent!, /\/hello/);
    assert.match(view.query('.tw-server-compiler__command')!.textContent!, /deploy --directory message-board$/);
    assert.match(view.main.textContent!, /turbowarp-kvs@0\.7\.3/);

    view.select()!.value = 'package.json';
    view.select()!.dispatchEvent(new view.main.ownerDocument.defaultView!.Event('change'));
    assert.equal(JSON.parse(view.query('pre')!.textContent!).name, 'message-board');
});

test('converts `try`, `throw` and `break` of Named Functions', async () => {
    const view = open(tryProject());
    await view.panel.convert();
    assert.equal(view.status(), '変換できました。', view.main.textContent!);
    assert.match(view.main.textContent!, /turbowarp-named-functions@0\.36\.2/);
    const code = [...view.select()!.options].map(({value}) => {
        view.select()!.value = value;
        view.select()!.dispatchEvent(new view.main.ownerDocument.defaultView!.Event('change'));
        return view.query('pre')!.textContent!;
    }).join('\n');
    assert.match(code, /out of stock/);
    assert.match(code, /loop-jump/);
});

test('explains a `break` that has no loop to leave', async () => {
    const view = open(tryProject(true));
    await view.panel.convert();
    assert.equal(view.status(), '変換できないところが 1 件あります。');
    assert.match(view.query('li')!.textContent!, /「繰り返しを抜ける」と「次の回へ進む」は、「制御」の繰り返しの中で/);
});

test('reads the project with the block ids of the screen', async () => {
    const view = open(helloProject());
    await view.panel.convert();
    assert.deepEqual(view.state.serializations, [{allowOptimization: false}]);
});

test('names the blocks that prevent the conversion and shows them', async () => {
    const view = open(helloProject('mouse'));
    await view.panel.convert();
    assert.equal(view.status(), '変換できないところが 1 件あります。');
    assert.equal(view.select(), null, 'there is nothing to save');
    assert.match(view.query('li')!.textContent!, /画面やスプライトがないので.*sensing_mousex/);
    view.button('ブロックを表示')!.click();
    // The sprite is called "Stage" too.
    assert.deepEqual(view.shown, [{targetId: 'target-1', blockId: 'mouse'}]);

    delete view.state.project.targets[1]!.blocks.mouse;
    view.button('ブロックを表示')!.click();
    assert.equal(view.shown.length, 1);
    assert.match(view.status()!, /もう作品にありません/);
});

test('without navigation the problem still names its block', async () => {
    const view = open(helloProject('mouse'), {showBlock: false, locale: 'en'});
    await view.panel.convert();
    assert.equal(view.status(), '1 problem prevents the conversion.');
    assert.match(view.query('li')!.textContent!, /sensing_mousex is not server-executable/);
    assert.equal(view.button('Show the block'), undefined);
});

test('explains an extension of an unknown version and a project without a route', async () => {
    const project = helloProject();
    project.turboWarpPlus = {extensions: [{id: KVS, sha256: '0'.repeat(64)}]};
    const view = open(project);
    await view.panel.convert();
    assert.match(view.query('li')!.textContent!, /この拡張の版は、変換できると確かめられていません/);

    view.state.project = {extensionURLs: {}, targets: [{isStage: true, name: 'Stage', blocks: {}}]};
    await view.panel.convert();
    assert.match(view.query('li')!.textContent!, /要求に答えるスクリプトがありません/);
});

test('says when the result no longer belongs to the project', async () => {
    const view = open(helloProject());
    view.runtime.emit('PROJECT_CHANGED');
    assert.equal(view.stale(), '', 'there is no result yet');
    await view.panel.convert();
    view.runtime.emit('PROJECT_CHANGED');
    assert.match(view.stale()!, /作品が変わりました/);
    await view.panel.convert();
    assert.equal(view.stale(), '');

    const running = view.panel.convert();
    view.runtime.emit('PROJECT_CHANGED');
    await running;
    assert.match(view.stale()!, /作品が変わりました/);

    view.runtime.emit('PROJECT_LOADED');
    assert.equal(view.select(), null, 'the files of another project are gone');
    assert.equal(view.status(), '');
});

test('a name that Cloudflare rejects does not start a conversion', async () => {
    const view = open(helloProject());
    for (const name of ['', 'My App', '-app', 'a'.repeat(56)]) {
        view.input.value = name;
        await view.panel.convert();
    }
    assert.deepEqual(view.state.serializations, []);
});

test('reports a project that cannot be read, and can be used again', async t => {
    t.mock.method(console, 'error', () => {});
    const view = open(helloProject());
    const {toJSON} = view.vm;
    view.vm.toJSON = () => {throw new Error('still loading');};
    await view.panel.convert();
    assert.equal(view.status(), '作品を変換できませんでした。 still loading');
    view.vm.toJSON = toJSON;
    await view.panel.convert();
    assert.equal(view.status(), '変換できました。');
});

test('leaves nothing behind when it closes', async () => {
    const view = open(helloProject());
    const running = view.panel.convert();
    view.panel.dispose();
    await running;
    assert.equal(view.main.childElementCount, 0);
    assert.deepEqual(view.runtime.eventNames(), []);
});

test('shows the text of a project as text', async () => {
    const project = helloProject('mouse');
    project.targets[1]!.name = '<img src=x onerror=alert(1)>';
    const view = open(project);
    await view.panel.convert();
    assert.equal(view.query('img'), null);
    assert.match(view.query('li')!.textContent!, /<img src=x/);
});

test('suggests a name that Cloudflare accepts', () => {
    assert.equal(defaultAppName('みんなの掲示板'), 'my-app');
    assert.equal(defaultAppName('Café 2'), 'cafe-2');
    assert.equal(defaultAppName(`${'a'.repeat(54)} b`), 'a'.repeat(54));
    assert.equal(serverCompilerTitle('ja-Hira'), 'サーバー用プログラム');
});

test('leads to the pages of GitHub that publish the project', async () => {
    const view = open(helloProject(), {title: 'Hello'});
    await view.panel.convert();
    const link = (text: string) => [...view.main.querySelectorAll('a')].find(item => item.textContent === text)!;
    const repository = () => view.main.querySelector<HTMLInputElement>('input[placeholder]')!;
    const type = (text: string) => {
        repository().value = text;
        repository().dispatchEvent(new view.main.ownerDocument.defaultView!.Event('input'));
    };
    assert.equal(link('GitHub でファイルを加える').hasAttribute('href'), false, 'no repository yet');

    type('someone/board');
    assert.equal(link('リポジトリのシークレットを開く').href, 'https://github.com/someone/board/settings/secrets/actions');
    const add = new URL(link('GitHub でファイルを加える').href);
    assert.equal(add.origin + add.pathname, 'https://github.com/someone/board/new/main');
    assert.equal(add.searchParams.get('filename'), '.github/workflows/publish-server.yml');
    assert.equal(add.searchParams.get('value'), publishWorkflow('hello'));

    await view.panel.convert();
    assert.equal(repository().value, 'someone/board', 'the repository outlives a conversion');
    type('https://example.com/someone/board');
    assert.equal(repository().getAttribute('aria-invalid'), 'true');
    assert.equal(link('GitHub Actions を開く').hasAttribute('href'), false);

    view.runtime.emit('PROJECT_LOADED');
    await view.panel.convert();
    assert.equal(repository().value, '', 'another project has another repository');
});

test('reads the usual ways to write a repository', () => {
    for (const text of ['a-b/c.d', ' https://github.com/a-b/c.d ', 'https://github.com/a-b/c.d.git', 'git@github.com:a-b/c.d.git', 'https://github.com/a-b/c.d/']) {
        assert.equal(repositoryPage(text), 'https://github.com/a-b/c.d', text);
    }
    for (const text of ['', 'a', 'a/..', 'a/b/c', 'http://github.com/a/b', 'https://github.com.example.com/a/b', 'a/b?x', 'javascript:a/b']) {
        assert.equal(repositoryPage(text), undefined, text);
    }
});

test('the workflow converts with the compiler of the panel, and only publishing sees the keys', async () => {
    const {dependencies} = JSON.parse(await readFile('package.json', 'utf8'));
    assert.equal(compilerPackage, `@kubohiroya/turbowarp-http-server@${dependencies['@kubohiroya/turbowarp-http-server']}`);
    const workflow = parse(publishWorkflow('my-app'));
    assert.deepEqual(workflow.permissions, {contents: 'read'});
    assert.deepEqual(workflow.on.push.branches, ['main']);
    assert.equal(workflow.jobs.publish.env.APP, 'my-app');
    const steps = workflow.jobs.publish.steps as Array<{name?: string}>;
    assert.deepEqual(steps.filter(step => JSON.stringify(step).includes('secrets.')).map(({name}) => name), ['Publish']);
    // Names that YAML could take for a number or a boolean.
    for (const name of ['1e3', 'true', '0x1']) assert.equal(parse(publishWorkflow(name)).jobs.publish.env.APP, name);
});
