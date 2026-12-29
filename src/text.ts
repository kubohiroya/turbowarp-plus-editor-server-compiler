// SPDX-License-Identifier: MPL-2.0
import type {AnyCompilerDiagnostic} from '@kubohiroya/turbowarp-http-server/compiler';

/** Clouds over a server, drawn in one color so that the editor can tint it. */
export const serverCompilerIcon = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g fill="none" stroke="#000" stroke-width="1.4" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7.5a2.7 2.7 0 0 1 .3-5.4 3.6 3.6 0 0 1 6.8 1 2.3 2.3 0 0 1 0 4.4Z"/>' +
    '<rect x="2.5" y="10" width="11" height="4.2" rx="1"/><path d="M5 12.1h.01M8 12.1h3"/></g></svg>');

const en = {
    title: 'Server program',
    intro: 'Converts the scripts that answer HTTP requests into a program for Cloudflare Workers. Nothing is sent or published here.',
    name: 'Name of the application',
    nameHelp: 'Lowercase letters, digits and hyphens. Publishing again under the same name replaces the application.',
    convert: 'Convert',
    converting: 'Converting…',
    done: 'The project was converted.',
    problems: (count: number) => count === 1 ? '1 problem prevents the conversion.' : `${count} problems prevent the conversion.`,
    problemsTitle: 'To correct',
    notesTitle: 'Works differently on the server',
    stage: 'Stage',
    show: 'Show the block',
    gone: 'This block is no longer in the project. Convert again.',
    changed: 'The project has changed since then. Convert again to include the changes.',
    failed: 'The project could not be converted.',
    versions: 'Extensions',
    files: 'Generated files',
    file: 'File',
    download: 'Save as ZIP',
    next: 'To publish it, unpack the ZIP and run this command in a terminal. It asks before it creates anything on Cloudflare.'
};

type Texts = typeof en;

const ja: Texts = {
    title: 'サーバー用プログラム',
    intro: 'HTTP の要求に答えるスクリプトを、Cloudflare Workers で動くプログラムに変換します。ここでは、送信も公開もしません。',
    name: 'アプリの名前',
    nameHelp: '英小文字、数字、ハイフンが使えます。同じ名前でもう一度公開すると、前のアプリを置き換えます。',
    convert: '変換する',
    converting: '変換しています…',
    done: '変換できました。',
    problems: count => `変換できないところが ${count} 件あります。`,
    problemsTitle: '直すところ',
    notesTitle: 'サーバーでは動きが変わるところ',
    stage: 'ステージ',
    show: 'ブロックを表示',
    gone: 'このブロックは、もう作品にありません。もう一度変換してください。',
    changed: '変換したあとで、作品が変わりました。変更を含めるには、もう一度変換してください。',
    failed: '作品を変換できませんでした。',
    versions: '拡張',
    files: 'できたファイル',
    file: 'ファイル',
    download: 'ZIP で保存',
    next: '公開するには、ZIP を展開し、ターミナルで次のコマンドを実行します。Cloudflare に何かを作る前に、確認があります。'
};

export const isJapanese = (locale: string): boolean => /^ja(?:-|$)/i.test(locale);
export const texts = (locale: string): Texts => isJapanese(locale) ? ja : en;
export const serverCompilerTitle = (locale: string): string => texts(locale).title;

/** What to do about the messages that people meet first. The compiler's own text is English and follows it. */
const japaneseProblems: Record<string, string> = {
    TW2_NO_ROUTES: '要求に答えるスクリプトがありません。HTTP の要求を受け取るハットから始まるスクリプトを作ってください。',
    TW2_EMPTY_HANDLER: 'ハットの下にブロックがありません。応答を返すブロックをつないでください。',
    TW2_ROUTE_INVALID: 'ハットのパスは、「/」で始まる文字を直接入力してください。',
    TW2_DUPLICATE_ROUTE: '同じ要求に答えるハットが2つ以上あります。1つにまとめてください。',
    TW2_MISSING_RESPONSE: '応答を返さずに終わることがあります。どの分かれ道でも、最後に応答を返してください。',
    TW2_RESPONSE_NOT_LAST: '応答を返すブロックのあとに、ほかのブロックがあります。応答を最後にしてください。',
    TW2_RESPONSE_AFTER_TERMINAL: '応答を返したあとに、ほかのブロックがあります。応答を最後にしてください。',
    TW2_MULTIPLE_RESPONSE: '応答を2回以上返しています。1回にしてください。',
    TW2_RESPONSE_IN_LOOP: '繰り返しの中では応答を返せません。繰り返しのあとに移してください。',
    TW2_UNSUPPORTED_COMMAND: 'このブロックは、サーバーでは使えません。',
    TW2_UNSUPPORTED_REPORTER: 'この値のブロックは、サーバーでは使えません。',
    TW2_UNSUPPORTED_BLOCK: 'このブロックは、サーバーでは使えません。',
    TW2_UNSUPPORTED_OPERATION: 'このブロックは、サーバーでは使えません。',
    TW2_RUNTIME_DEPENDENCY_UNSUPPORTED: 'サーバーには画面やスプライトがないので、このブロックは使えません。',
    TW2_UNSUPPORTED_CONTROL_FLOW: 'この制御のブロックは、サーバーでは使えません。',
    TW2_CONTROL_FLOW_UNSUPPORTED: 'この制御のブロックは、サーバーでは使えません。',
    TW2_UNBOUNDED_LOOP: '終わりが決まっていない繰り返しは使えません。回数を決めて繰り返してください。',
    TW2_GLOBAL_STATE_UNSUPPORTED: 'サーバーでは、変数やリストの値が次の要求まで残りません。KVS のブロックで保存してください。',
    TW2_MESSAGE_UNSUPPORTED: 'メッセージは、サーバーでは使えません。',
    TW2_CLONE_UNSUPPORTED: 'クローンは、サーバーでは使えません。',
    TW2_MISSING_REPORTER: '空いている欄があります。値のブロックを入れてください。',
    TW2_LOOP_BOUND_INVALID: '繰り返す回数は、0 から 1000 までの整数を直接入力してください。',
    TW2_LOOP_NESTING_EXCEEDED: '繰り返しの中の繰り返しが深すぎます。',
    TW2_DYNAMIC_STATUS: '応答の番号は、100 から 599 までの整数を直接入力してください。',
    TW2_DYNAMIC_LOOKUP_NAME: '調べる項目の名前は、文字を直接入力してください。',
    TW2_UNSAFE_HEADER: 'このヘッダーは、自分では設定できません。',
    TW2_EXTENSION_VERSION_UNKNOWN: 'この拡張の版は、変換できると確かめられていません。拡張の一覧から追加し直してください。',
    TW2_TARGET_NAME_INVALID: 'このアプリの名前は使えません。英小文字、数字、ハイフンで付け直してください。',
    TW2_ROUTE_FROM_NAME: '変換後は、このハットが1つのパスにだけ答えます。TurboWarp では、すべての要求に答えます。',
    TW2_SERVER_TIME_ZONE: '変換後の日時は、サーバーの時刻（世界標準時）になります。'
};

/** The message in the reader's language, and the compiler's own words when they say more. */
export function explain({code, message}: AnyCompilerDiagnostic, locale: string): {text: string; detail?: string} {
    if (!isJapanese(locale)) return {text: message};
    return {text: japaneseProblems[code] ?? 'このままでは変換できません。', detail: message};
}
