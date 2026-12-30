// SPDX-License-Identifier: MPL-2.0
import type {AnyCompilerDiagnostic, CompileProjectResult} from '@kubohiroya/turbowarp-http-server/compiler';
import {appNamePattern, defaultAppName, findBlock, readProject, type BlockPlace, type ServerCompilerVM} from './project.ts';
import {compilerPackage, publishLinks, publishWorkflow, repositoryPage, workflowPath} from './publish.ts';
import {explain, texts} from './text.ts';

export interface ServerCompilerPorts {
    vm: ServerCompilerVM;
    locale?: string;
    /** The project's title. It suggests the name of the application. */
    title?: string;
    /** Shows a block in the code area. Without it, the panel only names the block. */
    showBlock?(place: BlockPlace): void;
}

export interface ServerCompilerHandle {
    convert(): Promise<void>;
    dispose(): void;
}

type Converted = Extract<CompileProjectResult, {ok: true}>;

/** Files that a person looks for first. The rest follows in the compiler's order. */
const firstFile = 'src/core.generated.ts';
const target = 'cloudflare-workers';

let panels = 0;

/**
 * Fills an element with the panel. The compiler is loaded on the first conversion, so that the
 * editor does not load it for people who never use it.
 */
export function mountServerCompiler(element: HTMLElement, {vm, locale = 'en', title, showBlock}: ServerCompilerPorts): ServerCompilerHandle {
    const document = element.ownerDocument;
    const t = texts(locale);
    const id = `tw-server-compiler-${++panels}`;
    let disposed = false;
    let converting = false;
    /** Counts the edits, to tell whether the result still belongs to the project. */
    let edits = 0;
    /** Kept between conversions, but not saved. */
    let repository = '';

    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element, text = '', className = ''): HTMLElementTagNameMap[K] => {
        const child = document.createElement(tag);
        child.textContent = text;
        if (className) child.className = `tw-server-compiler__${className}`;
        parent.append(child);
        return child;
    };

    const root = make('section', element);
    root.className = 'tw-server-compiler';
    root.lang = locale;
    root.setAttribute('aria-label', t.title);
    // Typing here must not run the editor's shortcuts or the project's key blocks.
    const keepKeys = (event: Event): void => event.stopPropagation();
    for (const type of ['keydown', 'keyup', 'keypress']) root.addEventListener(type, keepKeys);

    make('p', root, t.intro);
    const form = make('form', root);
    const label = make('label', form, t.name);
    const name = make('input', form);
    name.id = label.htmlFor = `${id}-name`;
    name.value = defaultAppName(title);
    name.required = true;
    name.pattern = appNamePattern;
    name.autocomplete = 'off';
    name.spellcheck = false;
    const help = make('small', form, t.nameHelp);
    help.id = `${id}-help`;
    name.setAttribute('aria-describedby', help.id);
    const button = make('button', form, t.convert, 'main');
    const status = make('p', root, '', 'status');
    status.setAttribute('role', 'status');
    const stale = make('p', root, '', 'stale');
    stale.setAttribute('role', 'status');
    const output = make('div', root);

    const showProblem = (list: Element, diagnostic: AnyCompilerDiagnostic): void => {
        const item = make('li', list);
        const {text, detail} = explain(diagnostic, locale);
        const {sourceRef} = diagnostic;
        make('strong', item, text);
        if (detail) {
            const original = make('small', item, detail);
            original.lang = 'en';
        }
        if (!sourceRef) return;
        const place = make('div', item, '', 'place');
        make('span', place, sourceRef.targetIndex === 0 ? t.stage : sourceRef.targetName);
        make('code', place, sourceRef.opcode);
        if (!showBlock) return;
        const show = make('button', place, t.show);
        show.type = 'button';
        show.onclick = () => {
            const block = findBlock(vm, diagnostic);
            if (block) showBlock(block);
            else status.textContent = t.gone;
        };
    };

    const showProblems = (heading: string, diagnostics: readonly AnyCompilerDiagnostic[]): void => {
        if (diagnostics.length === 0) return;
        make('h3', output, heading);
        const list = make('ul', output, '', 'problems');
        for (const diagnostic of diagnostics) showProblem(list, diagnostic);
    };

    const showPublishing = (appName: string): void => {
        make('h3', output, t.githubTitle);
        make('p', output, t.githubIntro);
        const field = make('div', output, '', 'field');
        const repositoryLabel = make('label', field, t.repository);
        const input = make('input', field);
        input.id = repositoryLabel.htmlFor = `${id}-repository`;
        input.value = repository;
        input.placeholder = 'owner/repository';
        input.autocomplete = 'off';
        input.spellcheck = false;
        const steps = make('ol', output, '', 'steps');
        const link = (parent: Element, text: string, href?: string): HTMLAnchorElement => {
            const anchor = make('a', parent, text);
            anchor.target = '_blank';
            anchor.rel = 'noopener noreferrer';
            if (href) anchor.href = href;
            return anchor;
        };
        make('li', steps, t.stepPush);
        const token = make('li', steps, t.stepToken);
        link(token, t.openToken, 'https://dash.cloudflare.com/profile/api-tokens');
        const secretsStep = make('li', steps, t.stepSecrets);
        const secrets = link(secretsStep, t.openSecrets);
        const workflowStep = make('li', steps, t.stepWorkflow);
        const workflow = link(workflowStep, t.openWorkflow);
        const details = make('details', workflowStep);
        make('summary', details, workflowPath);
        const source = make('pre', details, publishWorkflow(appName));
        source.tabIndex = 0;
        source.setAttribute('aria-label', workflowPath);
        const runs = link(make('li', steps, t.stepRuns), t.openRuns);
        const showLinks = (): void => {
            repository = input.value;
            const page = repositoryPage(repository);
            const links = page ? publishLinks(page, appName) : undefined;
            // A link without an address cannot be followed, which shows that the repository is missing.
            for (const [anchor, href] of [[secrets, links?.secrets], [workflow, links?.workflow], [runs, links?.runs]] as const) {
                if (href) anchor.href = href;
                else anchor.removeAttribute('href');
            }
            input.setAttribute('aria-invalid', String(repository.trim() !== '' && !page));
        };
        input.oninput = showLinks;
        showLinks();
    };

    const showFiles = (appName: string, {files, lock}: Converted): void => {
        make('h3', output, t.files);
        const row = make('div', output, '', 'files');
        const fileLabel = make('label', row, t.file);
        const select = make('select', row);
        select.id = fileLabel.htmlFor = `${id}-file`;
        for (const path of Object.keys(files)) make('option', select, path).value = path;
        if (firstFile in files) select.value = firstFile;
        const save = make('button', row, t.download);
        save.type = 'button';
        save.onclick = async () => {
            try {
                saveFile(document, `${appName}.zip`, await zip(appName, files));
            } catch (error) {
                console.error(error);
                status.textContent = `${t.failed} ${messageOf(error)}`;
            }
        };
        const source = make('pre', output);
        source.tabIndex = 0;
        const showSource = (): void => {
            source.textContent = files[select.value] ?? '';
            source.setAttribute('aria-label', select.value);
            source.scrollTop = 0;
        };
        select.onchange = showSource;
        showSource();
        showPublishing(appName);
        make('h3', output, t.terminalTitle);
        make('p', output, t.next);
        make('pre', output, `npx ${compilerPackage} deploy --directory ${appName}`, 'command');
        if (lock.extensions.length === 0) return;
        const versions = lock.extensions.map(({packageName, packageVersion}) => `${packageName}@${packageVersion}`);
        make('small', output, `${t.versions}: ${versions.join(', ')}`);
    };

    const convert = async (): Promise<void> => {
        if (converting || disposed || !form.reportValidity()) return;
        converting = button.disabled = true;
        status.textContent = t.converting;
        stale.textContent = '';
        output.replaceChildren();
        const appName = name.value;
        const converted = edits;
        try {
            const project = readProject(vm);
            const {compileProject} = await import('@kubohiroya/turbowarp-http-server/compiler');
            const result = await compileProject(project, {target, name: appName});
            if (disposed) return;
            const problems = result.diagnostics.filter(({severity}) => severity === 'error');
            status.textContent = result.ok ? t.done : t.problems(problems.length);
            showProblems(t.problemsTitle, problems);
            showProblems(t.notesTitle, result.diagnostics.filter(({severity}) => severity === 'warning'));
            if (result.ok) showFiles(appName, result);
        } catch (error) {
            console.error(error);
            if (!disposed) status.textContent = `${t.failed} ${messageOf(error)}`;
        } finally {
            converting = button.disabled = false;
            if (!disposed && edits !== converted) markStale();
        }
    };

    const markStale = (): void => {
        if (!stale.textContent) stale.textContent = t.changed;
    };
    const edited = (): void => {
        edits += 1;
        if (output.hasChildNodes()) markStale();
    };
    // Another project: its result would be mistaken for the one of the project on the screen.
    const loaded = (): void => {
        edits += 1;
        repository = '';
        if (converting) return;
        status.textContent = stale.textContent = '';
        output.replaceChildren();
    };
    form.onsubmit = event => {
        event.preventDefault();
        void convert();
    };
    vm.runtime.on('PROJECT_CHANGED', edited);
    vm.runtime.on('PROJECT_LOADED', loaded);

    return {convert, dispose() {
        disposed = true;
        vm.runtime.removeListener('PROJECT_CHANGED', edited);
        vm.runtime.removeListener('PROJECT_LOADED', loaded);
        root.remove();
    }};
}

const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error);

/** Puts the files in a folder with the name of the application, where the command expects them. */
async function zip(folder: string, files: Readonly<Record<string, string>>): Promise<Blob> {
    const {default: JSZip} = await import('@turbowarp/jszip');
    const archive = new JSZip();
    for (const [path, text] of Object.entries(files)) archive.file(`${folder}/${path}`, text);
    return archive.generateAsync({type: 'blob', compression: 'DEFLATE'});
}

function saveFile(document: Document, fileName: string, data: Blob): void {
    const link = document.createElement('a');
    const url = URL.createObjectURL(data);
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
