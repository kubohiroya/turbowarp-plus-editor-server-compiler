// SPDX-License-Identifier: MPL-2.0

/** The tools of the generated workflow. The first one is the compiler of this panel; a test compares them. */
export const compilerPackage = '@kubohiroya/turbowarp-http-server@0.14.13';
const sourcePackage = '@kubohiroya/sb3-toolchain@0.41.0';

export const workflowPath = '.github/workflows/publish-server.yml';
/** The branch that the editor gives a new repository. */
export const publishedBranch = 'main';

/**
 * A GitHub Actions workflow for a repository that holds a project folder of the editor. It converts the
 * project again, so that no generated file has to be kept, and publishes it. The name comes from
 * `appNamePattern`, which leaves nothing that YAML or the shell could read differently.
 */
export const publishWorkflow = (appName: string): string => `# Converts the project in this repository and publishes it on Cloudflare Workers.
# It needs the secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID of this repository.
name: Publish server program
on:
  push:
    branches: [${publishedBranch}]
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: publish-server
  cancel-in-progress: false
jobs:
  publish:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      APP: "${appName}"
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
          path: project
      - uses: actions/setup-node@v6
        with:
          node-version: 24
      - name: Convert the project
        run: |
          npx --yes ${sourcePackage} build project --output project.sb3 --yes
          npx --yes ${compilerPackage} compile --input project.sb3 --output app --name "$APP" --target cloudflare-workers
      - name: Install the tools of the program
        run: npm install --no-audit --no-fund
        working-directory: app
      - name: Publish
        run: npx --yes ${compilerPackage} deploy --directory app --yes --update
        env:
          CLOUDFLARE_API_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: \${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
`;

/** Reads "owner/name" or the address of a repository on GitHub, and returns its page. */
export function repositoryPage(text: string): string | undefined {
    const match = /^(?:https:\/\/github\.com\/|git@github\.com:)?([a-z\d](?:[a-z\d-]{0,38}))\/([\w.-]{1,100}?)(?:\.git)?\/?$/i.exec(text.trim());
    if (!match || /^\.{1,2}$/.test(match[2]!)) return undefined;
    return `https://github.com/${match[1]}/${match[2]}`;
}

/** Pages of GitHub, where the person signs in and decides. The panel itself sends nothing. */
export const publishLinks = (page: string, appName: string) => ({
    secrets: `${page}/settings/secrets/actions`,
    workflow: `${page}/new/${publishedBranch}?${new URLSearchParams({filename: workflowPath, value: publishWorkflow(appName)})}`,
    runs: `${page}/actions`
});
