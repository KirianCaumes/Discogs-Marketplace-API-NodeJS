/**
 * {@link https://github.com/okonet/lint-staged#configuration} Documentation
 * @type {import('lint-staged').Config}
 */
module.exports = {
    '*.{ts,mts}': [
        "bash -c 'tsc --noEmit'",
        'oxfmt --check --no-error-on-unmatched-pattern',
        'oxlint --no-error-on-unmatched-pattern',
        'cspell --no-progress --no-must-find-files',
    ],
    '*.{js,mjs}': [
        'oxfmt --check --no-error-on-unmatched-pattern',
        'oxlint --no-error-on-unmatched-pattern',
        'cspell --no-progress --no-must-find-files',
    ],
    '*.{html,json,svg,yml,xml}': ['oxfmt --check --no-error-on-unmatched-pattern', 'cspell --no-progress --no-must-find-files'],
}
