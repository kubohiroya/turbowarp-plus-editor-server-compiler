// SPDX-License-Identifier: MPL-2.0
import type {AnyCompilerDiagnostic} from '@kubohiroya/turbowarp-http-server/compiler';

type Listener = () => void;

/** The part of the editor's VM that the panel uses. */
export interface ServerCompilerVM {
    toJSON(targetId?: string, options?: {allowOptimization?: boolean}): string;
    runtime: {
        targets: ReadonlyArray<{
            id: string;
            isStage: boolean;
            isOriginal: boolean;
            getName(): string;
            blocks: {getBlock(id: string): unknown};
        }>;
        on(event: string, listener: Listener): unknown;
        removeListener(event: string, listener: Listener): unknown;
    };
}

export interface BlockPlace {targetId: string; blockId: string}

/** The project as the compiler reads it. Optimization would give the blocks other ids than on the screen. */
export const readProject = (vm: ServerCompilerVM): unknown =>
    JSON.parse(vm.toJSON(undefined, {allowOptimization: false}));

/** The block that a message is about, or undefined when it is not in the open project any more. */
export function findBlock(vm: ServerCompilerVM, {sourceRef}: AnyCompilerDiagnostic): BlockPlace | undefined {
    if (!sourceRef) return undefined;
    // A sprite can be named "Stage" as well, so the stage is found by its place in the file.
    const target = vm.runtime.targets.find(item => item.isOriginal && (sourceRef.targetIndex === 0 ?
        item.isStage : !item.isStage && item.getName() === sourceRef.targetName));
    return target?.blocks.getBlock(sourceRef.blockId) ? {targetId: target.id, blockId: sourceRef.blockId} : undefined;
}

/** Workers allow only these characters, and a name with object storage has at most 55 of them. */
export const appNamePattern = '[a-z0-9][a-z0-9\\-]{0,54}';

/** A name for the application, from the project's title when it has usable letters. */
export function defaultAppName(title = ''): string {
    const name = title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 55).replace(/^-+|-+$/g, '');
    return name || 'my-app';
}
