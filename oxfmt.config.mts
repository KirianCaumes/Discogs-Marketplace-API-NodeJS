import { readdirSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'oxfmt'

export default defineConfig({
    tabWidth: 4,
    semi: false,
    singleQuote: true,
    printWidth: 140,
    arrowParens: 'avoid',
    singleAttributePerLine: true,
    sortPackageJson: false,
    sortImports: {
        newlinesBetween: false,
        groups: ['builtin', 'external', 'internal', ['parent', 'sibling', 'index'], 'type', 'unknown'],
        // The path alias is bare (`scrapers/...`, `search`): what tells an internal import from a package is the entries of `src/`
        internalPattern: readdirSync(path.join(import.meta.dirname, 'src'), { withFileTypes: true }).map(entry =>
            entry.isDirectory() ? `${entry.name}/` : entry.name.replace(/\.ts$/, ''),
        ),
    },
    overrides: [{ files: ['*.json', '*.yml'], options: { tabWidth: 2 } }],
    ignorePatterns: ['dist', 'package-lock.json', '*.md', '*.MD'],
})
