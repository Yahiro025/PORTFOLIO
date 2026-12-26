import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { ascii, forAll, oneOf } from './prop.test-helper.mjs'
import { validatePortfolioData, validatePortfolioItems } from './portfolio.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const isPublicFile = path => {
    try {
        return statSync(join(root, 'public', path)).isFile()
    } catch {
        return false
    }
}

const project = (overrides = {}) => ({
    id: 'scholaraid',
    kind: 'project',
    title: 'ScholarAid',
    year: '2026',
    meta: 'Live project · TypeScript · 2026',
    summary: 'A scholarship application built as a student project.',
    sourceUrl: 'https://github.com/Yahiro025/ScholarAid',
    liveUrl: 'https://scholar-aid-rho.vercel.app',
    posterUrl: '/previews/scholaraid.webp',
    highlights: [],
    ...overrides
})

const validData = () => ({
    projects: [project()],
    openSource: [{
        id: 'tabby',
        project: 'Tabby',
        repo: 'Eugeny/tabby',
        stars: 75528,
        area: 'Electron · desktop UX',
        prs: [{
            number: 11651,
            title: 'Flash taskbar/dock icon when the terminal bell rings',
            url: 'https://github.com/Eugeny/tabby/pull/11651',
            mergedAt: '2026-09-11'
        }]
    }],
    orbitCards: [{
        id: 'scholaraid-d1',
        src: '/orbit/scholaraid-d1.webp',
        thumbSrc: '/orbit/thumb/scholaraid-d1.webp',
        width: 1100,
        height: 688,
        ref: 'scholaraid',
        label: 'ScholarAid · home'
    }],
    contact: {
        email: 'bennettpayoyo3.14@gmail.com',
        linkedin: 'https://www.linkedin.com/in/bennett-payoyo/',
        github: 'https://github.com/Yahiro025',
        resume: '/resume.pdf'
    }
})

const badUrl = oneOf(
    'http://example.com',
    'javascript:alert(1)',
    'not a url',
    '//example.com',
    'ftp://example.com',
    'https://'
)

test('portfolio item ids must be unique', () => {
    forAll(ascii(0, 12), suffix => {
        const id = `id-${suffix}`

        assert.throws(
            () => validatePortfolioItems([project({ id }), project({ id })]),
            /Duplicate portfolio item id/
        )
        return true
    })
})

test('project live and source URLs must be valid HTTPS URLs', () => {
    forAll(badUrl, url => {
        assert.throws(() => validatePortfolioItems([project({ liveUrl: url })]))
        assert.throws(() => validatePortfolioItems([project({ sourceUrl: url })]))
        return true
    })
})

test('valid HTTPS project URLs pass validation', () => {
    forAll(ascii(0, 24), path => {
        const url = `https://example.com/${encodeURIComponent(path)}`

        assert.doesNotThrow(() => validatePortfolioItems([project({ liveUrl: url, sourceUrl: url })]))
        return true
    })
})

test('resume items require a PDF URL', () => {
    assert.throws(
        () => validatePortfolioItems([{
            id: 'resume',
            kind: 'resume',
            title: 'Resume',
            year: '2026',
            meta: 'Current',
            summary: 'Resume',
            school: 'PUP',
            program: 'BSCS',
            status: 'Second year',
            sourceUrl: 'https://github.com/Yahiro025/My-Resume',
            highSchools: [],
            focus: []
        }]),
        /Resume PDF URL is required: resume/
    )
})

test('portfolio data accepts a coherent project, contribution, orbit card, and contact', () => {
    const data = validData()

    assert.equal(validatePortfolioData(data), data)
})

test('ids are unique across projects, open source, and orbit cards', () => {
    const base = validData()

    assert.throws(
        () => validatePortfolioData({ ...base, openSource: [{ ...base.openSource[0], id: base.projects[0].id }] }),
        /Duplicate portfolio id/
    )
    assert.throws(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...base.orbitCards[0], id: base.projects[0].id }] }),
        /Duplicate portfolio id/
    )
    assert.throws(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...base.orbitCards[0], id: base.openSource[0].id }] }),
        /Duplicate portfolio id/
    )
})

test('every external portfolio URL must be HTTPS', () => {
    forAll(badUrl, url => {
        const base = validData()

        assert.throws(() => validatePortfolioData({ ...base, projects: [project({ liveUrl: url })] }))
        assert.throws(() => validatePortfolioData({ ...base, projects: [project({ sourceUrl: url })] }))
        assert.throws(() => validatePortfolioData({
            ...base,
            openSource: [{ ...base.openSource[0], prs: [{ ...base.openSource[0].prs[0], url }] }]
        }))
        assert.throws(() => validatePortfolioData({ ...base, contact: { ...base.contact, linkedin: url } }))
        assert.throws(() => validatePortfolioData({ ...base, contact: { ...base.contact, github: url } }))
        return true
    })
})

test('orbit cards must reference a known project or pull request', () => {
    const base = validData()
    const card = base.orbitCards[0]

    assert.throws(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...card, ref: 'missing' }] }),
        /unknown/
    )
    assert.throws(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...card, ref: 'tabby' }] }),
        /pull request/
    )
    assert.throws(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...card, ref: 'tabby', prNumber: 1 }] }),
        /pull request/
    )
    assert.throws(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...card, prNumber: 11651 }] }),
        /Project orbit/
    )
    assert.doesNotThrow(
        () => validatePortfolioData({ ...base, orbitCards: [{ ...card, ref: 'tabby', prNumber: 11651 }] })
    )
})

test('orbit cards require a matching thumbnail derivative', () => {
    const base = validData()
    const card = base.orbitCards[0]

    assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, thumbSrc: undefined }] }))
    assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, thumbSrc: '/orbit/thumb/other.webp' }] }))
    assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, thumbSrc: 'https://example.com/x.webp' }] }))
})

test('orbit sources must be orbit webp files', () => {
    const base = validData()
    const card = base.orbitCards[0]
    const invalid = ['/orbit/', '/orbit/.webp', '/orbit/thumb/x.webp', '/orbit/x.jpg', '/orbit/nested/x.webp']

    for (const src of invalid) {
        const thumbSrc = `/orbit/thumb/${src.split('/').pop()}`

        assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, src, thumbSrc }] }))
    }
})

test('orbit cards require a label', () => {
    const base = validData()
    const card = base.orbitCards[0]

    for (const label of ['', '   ']) {
        assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, label }] }))
    }
})

test('orbit dimensions must be positive integers', () => {
    forAll(oneOf(0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY), size => {
        const base = validData()
        const card = base.orbitCards[0]

        assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, width: size }] }))
        assert.throws(() => validatePortfolioData({ ...base, orbitCards: [{ ...card, height: size }] }))
        return true
    })
})

const sourceFiles = (directory = join(root, 'src')) => readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)

    return entry.isDirectory() ? sourceFiles(path) : [path]
})

const isProductionSource = file => /\.(?:ts|tsx|mjs|js|css)$/.test(file) && !/\.test\.mjs$/.test(file)

const localAssetReferences = () => {
    const references = new Map()

    for (const file of sourceFiles().filter(isProductionSource)) {
        const source = readFileSync(file, 'utf8')

        for (const match of source.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
            const literal = match[2].replace(/\$\{[^}]*\}/g, '')

            for (const pathMatch of literal.matchAll(/\/[A-Za-z0-9_@.%+~-][^\s'"`]*/g)) {
                const start = pathMatch.index

                if (start !== 0 && !/\s/.test(literal[start - 1])) continue

                const path = pathMatch[0].split(/[?#]/)[0]

                if (path.startsWith('//') || !/\.[a-z0-9]{2,5}$/i.test(path)) continue

                references.set(path, file)
            }
        }
    }

    return references
}

test('every local asset referenced in src exists in public', () => {
    const missing = [...localAssetReferences()]
        .filter(([path]) => !isPublicFile(path))
        .map(([path, file]) => `${path} (${file})`)

    assert.deepEqual(missing, [])
})

test('source ships no iframe or Base64 image payloads', () => {
    const offenders = []

    for (const file of sourceFiles().filter(isProductionSource)) {
        const source = readFileSync(file, 'utf8')

        if (/<iframe\b/.test(source) || /data:image\//.test(source)) offenders.push(file)
    }

    assert.deepEqual(offenders, [])
})

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '@/lib/portfolio' && context.parentURL?.includes('folio.ts?validation-wired')) {
            const source = "export const validatePortfolioData = () => { throw new Error('folio validation ran') }"

            return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true }
        }

        if (!specifier.startsWith('@/')) return nextResolve(specifier, context)

        const base = join(root, 'src', specifier.slice(2))
        const target = existsSync(base) ? base : `${base}.ts`

        return nextResolve(pathToFileURL(target).href, context)
    }
})

const { CONTACT, ORBIT_CARDS, openSource, projects } = await import('../constants/folio.ts')

test('orbit cards reference real projects, pull requests, and image derivatives', () => {
    const projectIds = new Set(projects.map(item => item.id))
    const contributions = new Map(openSource.map(item => [item.id, item]))

    for (const card of ORBIT_CARDS) {
        const contribution = contributions.get(card.ref)

        assert.ok(projectIds.has(card.ref) || contribution, `${card.id} references ${card.ref}`)

        if (contribution) {
            assert.ok(
                contribution.prs.some(pr => pr.number === card.prNumber),
                `${card.id} references ${card.ref}#${card.prNumber}`
            )
        } else {
            assert.equal(card.prNumber, undefined, `${card.id} project cards carry no PR number`)
        }

        assert.ok(isPublicFile(card.src), `${card.id} source image exists`)

        assert.ok(card.thumbSrc, `${card.id} has a thumbnail`)
        assert.ok(isPublicFile(card.thumbSrc), `${card.id} thumbnail exists`)
    }
})

test('current folio constants satisfy the full portfolio contract', () => {
    assert.doesNotThrow(() => validatePortfolioData({
        projects,
        openSource,
        orbitCards: ORBIT_CARDS,
        contact: CONTACT
    }))
})

test('folio validates its constants at import time', async () => {
    await assert.rejects(import('../constants/folio.ts?validation-wired'), /folio validation ran/)
})

test('contact links are valid HTTPS URLs and the resume is a local asset', () => {
    for (const url of [CONTACT.linkedin, CONTACT.github, CONTACT.x]) {
        assert.equal(new URL(url).protocol, 'https:')
    }

    assert.ok(CONTACT.resume.startsWith('/'))
    assert.ok(isPublicFile(CONTACT.resume))
})

test('protected platform configuration keeps its effective values', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, '__dirname')
    let config

    try {
        globalThis.__dirname = root
        config = (await import('../../next.config.ts')).default
    } finally {
        if (descriptor) Object.defineProperty(globalThis, '__dirname', descriptor)
        else delete globalThis.__dirname
    }

    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

    assert.equal(config.productionBrowserSourceMaps, false)
    assert.equal(config.typescript.ignoreBuildErrors, true)
    assert.equal(config.experimental.cpus, 1)
    assert.equal(config.experimental.workerThreads, false)
    assert.equal(pkg.scripts.dev, 'next dev --turbopack')
    assert.equal(pkg.scripts.build, 'next build')
    assert.equal(pkg.scripts.start, 'next start')
})
