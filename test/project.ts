import {EventEmitter} from 'node:events';
import type {ServerCompilerVM} from '../src/index.ts';

const HTTP = 'kubohiroyaturbowarphttpserver';
export const KVS = 'kubohiroyakvs';
const KVS_0_7_3 = '372212c0e3c8cf4700ca2957fbd95a3341b4c1f865d17d77c1f811187d9e40c0';

const FUNCTIONS = 'kubohiroyanamedfunctions';
const FUNCTIONS_0_36_1 = '9bb1b71727b80870017c66c2e52576c8a4c46ae3949b5771b57478745829692a';

type Block = {opcode: string; next: string | null; parent: string | null; inputs: object; fields: object; topLevel: boolean};
type Target = {isStage: boolean; name: string; blocks: Record<string, Block>};
export type Project = {targets: Target[]; extensionURLs: object; turboWarpPlus?: object};

const block = (opcode: string, next: string | null, inputs: object = {}, topLevel = false, fields: object = {}): Block =>
    ({opcode, next, parent: null, inputs, fields, topLevel});
const text = (value: string) => [1, [10, value]];

/** GET /hello answers with a stored value. The extension is saved the way the editor's catalog does it. */
export function helloProject(answer: 'stored' | 'mouse' = 'stored'): Project {
    return {
        extensionURLs: {},
        turboWarpPlus: {schemaVersion: 1, extensions: [{
            id: KVS, version: '0.7.3', sha256: KVS_0_7_3, execution: 'unsandboxed', capabilities: [], dependencies: [],
            source: {type: 'remote-cacheable', url: 'https://cdn.jsdelivr.net/npm/@kubohiroya/turbowarp-kvs@0.7.3/dist/kvs.js'}
        }]},
        targets: [{isStage: true, name: 'Stage', blocks: {}}, {
            isStage: false,
            name: 'Stage',
            blocks: {
                hat: block(`${HTTP}_whenHttpRouteRequested`, 'answer', {PATH: text('/hello')}, true, {METHOD: ['GET', null]}),
                answer: block(`${HTTP}_respondWithText`, null, {BODY: [3, answer, [10, '']]}),
                stored: block(`${KVS}_getValue`, null, {NAMESPACE: text('n'), KEY: text('k')}),
                mouse: block('sensing_mousex', null)
            }
        }]
    };
}

/** GET /hello throws an error and answers with what `if it fails` received. */
export function tryProject(): Project {
    return {
        extensionURLs: {},
        turboWarpPlus: {schemaVersion: 1, extensions: [{
            id: FUNCTIONS, version: '0.36.1', sha256: FUNCTIONS_0_36_1, execution: 'unsandboxed', capabilities: [], dependencies: [],
            source: {type: 'remote-cacheable', url: 'https://cdn.jsdelivr.net/npm/@kubohiroya/turbowarp-named-functions@0.36.1/dist/turbowarp-named-functions.js'}
        }]},
        targets: [{isStage: true, name: 'Stage', blocks: {}}, {
            isStage: false,
            name: 'Server',
            blocks: {
                hat: block(`${HTTP}_whenHttpRouteRequested`, 'attempt', {PATH: text('/hello')}, true, {METHOD: ['GET', null]}),
                attempt: block(`${FUNCTIONS}_tryCatch`, null, {SUBSTACK: [2, 'raise'], SUBSTACK2: [2, 'answer']}),
                raise: block(`${FUNCTIONS}_throwError`, null, {VALUE: text('out of stock')}),
                answer: block(`${HTTP}_respondWithText`, null, {BODY: [3, 'caught', [10, '']]}),
                caught: block(`${FUNCTIONS}_caughtError`, null, {}, false, {PART: ['message', null]})
            }
        }]
    };
}

/** The part of the VM that the panel uses, around a project that a test can replace. */
export function fakeVM(project: Project) {
    const runtime = new EventEmitter();
    const state = {project, serializations: [] as unknown[]};
    const vm: ServerCompilerVM = {
        toJSON(_targetId, options) {
            state.serializations.push(options);
            return JSON.stringify(state.project);
        },
        runtime: runtime as unknown as ServerCompilerVM['runtime']
    };
    Object.defineProperty(runtime, 'targets', {get: () => state.project.targets.map(({isStage, name, blocks}, index) => ({
        id: `target-${index}`, isStage, isOriginal: true, getName: () => name, blocks: {getBlock: (id: string) => blocks[id]}
    }))});
    return {vm, state, runtime};
}
