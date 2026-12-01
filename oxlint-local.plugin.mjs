// A JS plugin gets no type information: a boolean is only known as one when its declaration shows it

import path from 'node:path'

const BOOLEAN_PREFIX = /^(is|should|has|can|did|will|are)[A-Z][a-zA-Z0-9]*$/

const nameOf = node => {
    if (node.type === 'Identifier') return node.name
    return node.type === 'MemberExpression' && node.property.type === 'Identifier' ? node.property.name : ''
}

const looksBoolean = node => {
    switch (node?.type) {
        case 'Literal':
            return typeof node.value === 'boolean'
        case 'UnaryExpression':
            return node.operator === '!'
        case 'BinaryExpression':
            return ['===', '!==', '==', '!=', '<', '>', '<=', '>=', 'in', 'instanceof'].includes(node.operator)
        case 'LogicalExpression':
            return looksBoolean(node.left) && looksBoolean(node.right)
        case 'ConditionalExpression':
            return looksBoolean(node.consequent) && looksBoolean(node.alternate)
        case 'AwaitExpression':
            return looksBoolean(node.argument)
        case 'TSNonNullExpression':
        case 'TSAsExpression':
        case 'ChainExpression':
            return looksBoolean(node.expression)
        case 'CallExpression':
            return (
                BOOLEAN_PREFIX.test(nameOf(node.callee)) ||
                /^(Boolean|includes|some|every|startsWith|endsWith|test|has|isArray|hasOwn)$/.test(nameOf(node.callee))
            )
        default:
            return false
    }
}

const bindings = (pattern, found = []) => {
    switch (pattern?.type) {
        case 'Identifier':
            found.push(pattern)
            break
        case 'ObjectPattern':
            pattern.properties.forEach(property => bindings(property.type === 'RestElement' ? property.argument : property.value, found))
            break
        case 'ArrayPattern':
            pattern.elements.forEach(element => bindings(element, found))
            break
        case 'AssignmentPattern':
            bindings(pattern.left, found)
            break
        case 'RestElement':
            bindings(pattern.argument, found)
            break
        default:
    }
    return found
}

export default {
    meta: { name: 'local' },
    rules: {
        /** Variables in camelCase, PascalCase or UPPER_CASE, functions in camelCase or PascalCase, types in PascalCase */
        'naming-format': {
            meta: {
                type: 'suggestion',
                schema: [],
                messages: { format: '{{kind}} name `{{name}}` must match one of the following formats: {{formats}}' },
            },
            create(context) {
                const check = (id, kind, formats) => {
                    if (!id || formats.some(([, matches]) => matches(id.name))) return
                    context.report({
                        node: id,
                        messageId: 'format',
                        data: { kind, name: id.name, formats: formats.map(([label]) => label).join(', ') },
                    })
                }
                const camel = ['camelCase', name => name[0] === name[0].toLowerCase() && !name.includes('_')]
                const pascal = ['PascalCase', name => name[0] === name[0].toUpperCase() && !name.includes('_')]
                const type = node => check(node.id, 'Type', [pascal])

                return {
                    VariableDeclarator: node =>
                        bindings(node.id).forEach(id =>
                            check(id, 'Variable', [
                                camel,
                                pascal,
                                ['UPPER_CASE', name => name === name.toUpperCase() && !/^_|_$|__/.test(name)],
                            ]),
                        ),
                    FunctionDeclaration: node => check(node.id, 'Function', [camel, pascal]),
                    FunctionExpression: node => check(node.id, 'Function', [camel, pascal]),
                    ClassDeclaration: type,
                    TSInterfaceDeclaration: type,
                    TSTypeAliasDeclaration: type,
                    TSEnumDeclaration: type,
                    TSTypeParameter: node => check(node.name, 'Type', [pascal]),
                }
            },
        },
        /** A variable whose declaration shows a boolean starts with is, should, has, can, did, will or are */
        'boolean-prefix': {
            meta: {
                type: 'suggestion',
                schema: [{ type: 'object', properties: { allow: { type: 'string' } }, additionalProperties: false }],
                messages: { prefix: 'Boolean `{{name}}` must start with is, should, has, can, did, will or are, followed by PascalCase' },
            },
            create(context) {
                const allow = context.options[0]?.allow ? new RegExp(context.options[0].allow) : undefined
                const check = id => {
                    if (BOOLEAN_PREFIX.test(id.name) || allow?.test(id.name)) return
                    context.report({ node: id, messageId: 'prefix', data: { name: id.name } })
                }

                return {
                    VariableDeclarator(node) {
                        if (node.id.type === 'Identifier') {
                            if (node.id.typeAnnotation?.typeAnnotation.type === 'TSBooleanKeyword' || looksBoolean(node.init))
                                check(node.id)
                            return
                        }
                        const isBooleanState =
                            node.init?.type === 'CallExpression' &&
                            nameOf(node.init.callee) === 'useState' &&
                            looksBoolean(node.init.arguments[0])
                        if (node.id.type === 'ArrayPattern' && isBooleanState && node.id.elements[0]?.type === 'Identifier')
                            check(node.id.elements[0])
                    },
                }
            },
        },
        /** A file ends with the suffix of its folder (`byFolder`, a regex per folder name) and with a known one (`known`) */
        'file-suffix': {
            meta: {
                type: 'suggestion',
                schema: [
                    {
                        type: 'object',
                        properties: { byFolder: { type: 'object', additionalProperties: { type: 'string' } }, known: { type: 'string' } },
                        additionalProperties: false,
                    },
                ],
                messages: {
                    byFolder: 'A file of `{{folder}}/` must match `{{pattern}}`',
                    known: 'File name `{{name}}` must match `{{pattern}}`',
                },
            },
            create(context) {
                const { byFolder = {}, known } = context.options[0] ?? {}
                const name = path.basename(context.filename)
                const folder = path.basename(path.dirname(context.filename))

                return {
                    Program(node) {
                        if (byFolder[folder] && !new RegExp(byFolder[folder]).test(name))
                            context.report({ node, messageId: 'byFolder', data: { folder, pattern: byFolder[folder] } })
                        if (known && !new RegExp(known).test(name))
                            context.report({ node, messageId: 'known', data: { name, pattern: known } })
                    },
                }
            },
        },
        /** A named default export starts with the name of its file, a hook after its `use` */
        'default-export': {
            meta: {
                type: 'suggestion',
                schema: [],
                messages: { name: 'Default export `{{name}}` must start with the name of its file, `{{base}}`' },
            },
            create(context) {
                // A digit sticks to the word before it, so that `get2faCode` matches `get-2fa-code`
                const toKebabCase = name =>
                    name
                        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
                        .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
                        .replace(/_/g, '-')
                        .toLowerCase()
                        .replace(/-(?=\d)/g, '')
                const file = path.basename(context.filename).split('.')[0]
                // A leading underscore marks a shared base (`_base.entity.ts`), it is not part of the name
                const base = toKebabCase(file.replace(/^_/, ''))

                return {
                    ExportDefaultDeclaration(node) {
                        const id = node.declaration.type === 'Identifier' ? node.declaration : node.declaration.id
                        if (!id) return
                        const name = toKebabCase(id.name)
                        if (![name, name.replace(/^use-/, '')].some(candidate => candidate === base || candidate.startsWith(`${base}-`)))
                            context.report({ node: id, messageId: 'name', data: { name: id.name, base: file } })
                    },
                }
            },
        },
        /** A disable directive says why, after ` -- ` */
        'require-disable-reason': {
            meta: { type: 'suggestion', schema: [], messages: { reason: 'Say why the rule is disabled, after ` -- `' } },
            create(context) {
                return {
                    Program() {
                        for (const comment of context.sourceCode.getAllComments())
                            if (/^\s*(?:eslint|oxlint)-disable(?!.* -- \S)/s.test(comment.value))
                                context.report({ loc: comment.loc, messageId: 'reason' })
                    },
                }
            },
        },
        /** No em-dash anywhere in a file, comments included */
        'no-em-dash': {
            meta: { type: 'suggestion', schema: [], messages: { emDash: 'No em-dash: use a comma, a colon or parentheses' } },
            create(context) {
                return {
                    Program() {
                        for (const match of context.sourceCode.text.matchAll(/\u2014/g))
                            context.report({
                                loc: {
                                    start: context.sourceCode.getLocFromIndex(match.index),
                                    end: context.sourceCode.getLocFromIndex(match.index + 1),
                                },
                                messageId: 'emDash',
                            })
                    },
                }
            },
        },
    },
}
