import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..')

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (!specifier.startsWith('@/')) return nextResolve(specifier, context)

        const base = resolve(src, specifier.slice(2))

        return nextResolve(pathToFileURL(existsSync(`${base}.tsx`) ? `${base}.tsx` : `${base}.ts`).href, context)
    },
    load(url, context, nextLoad) {
        if (!url.endsWith('.tsx')) return nextLoad(url, context)

        const source = readFileSync(fileURLToPath(url), 'utf8')
        const { outputText } = ts.transpileModule(source, {
            fileName: 'activity.tsx',
            compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX }
        })

        return { format: 'module', source: outputText, shortCircuit: true }
    }
})

const { Activity } = await import('../components/landing/activity.tsx')

const renderActivity = (days, { startWeekday = 3, startDate = '2026-09-16', totalContributions = 15, mergedAt = [] } = {}) =>
    renderToStaticMarkup(createElement(Activity, {
        github: {
            login: 'test',
            publicRepos: 0,
            totalContributions,
            fetchedAt: '2026-09-23T00:00:00.000Z',
            repos: [],
            contributions: { startDate, startWeekday, days }
        },
        openSource: {
            contributions: [{ prs: mergedAt.map((date, number) => ({ number, title: '', url: '', mergedAt: date })) }],
            prCount: mergedAt.length,
            repoCount: 1
        }
    }))

test('the ribbon renders settled on the latest week with an accessible slider', () => {
    // Wednesday 16 to Saturday 19 September, then Sunday 20 to Wednesday 23.
    const html = renderActivity([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [0, 0], [3, 3], [2, 2]])

    assert.match(html, /role="slider" aria-label="Contributions per week"/)
    assert.match(html, /tabindex="0"/i)
    assert.match(html, /aria-valuenow="1" aria-valuemin="0" aria-valuemax="1"/)
    assert.match(html, /aria-valuetext="20–23 Sep, 9 contributions, 15 in total"/)
    // The latest week is unfinished, so it is not compared with a full one.
    assert.doesNotMatch(html, /activity-ribbon__delta/)
})

test('a finished week shows its change from the week before', () => {
    const html = renderActivity([...Array(7).fill([2, 1]), ...Array(7).fill([3, 1])], { startDate: '2026-09-13', startWeekday: 0 })

    assert.match(html, /activity-ribbon__delta" data-up="true"/)
    assert.match(html, /50\.0% from the previous week/)
})

test('merged pull requests mark their week and the totals', () => {
    const html = renderActivity(Array.from({ length: 14 }, () => [2, 1]), {
        startDate: '2026-09-13',
        startWeekday: 0,
        mergedAt: ['2026-09-14', '2026-09-20', '2026-09-26']
    })

    assert.equal(html.match(/activity-ribbon__merge/g).length, 2)
    assert.match(html, /20–26 Sep, 14 contributions, 28 in total, 2 open-source pull requests merged"/)
    assert.match(html, /<dt>Open-source merges<\/dt><dd>3<small> across 1 project<\/small><\/dd>/)
    assert.match(html, /<dt>Current streak<\/dt><dd>14 days<\/dd>/)
})

test('a full contribution year keeps its markup compact', () => {
    const html = renderActivity(Array.from({ length: 366 }, (_, i) => [i % 17, 1]))
    const ribbon = html.slice(html.indexOf('role="slider"'))

    assert.ok(Buffer.byteLength(ribbon) < 16000)
    assert.doesNotMatch(ribbon, /NaN|Infinity/)
})

test('month labels include a new year in the final partial week', () => {
    // Saturday 20 December through Friday 2 January ends in the first week of the new year.
    const html = renderActivity(Array.from({ length: 14 }, () => [1, 1]), {
        startDate: '2025-12-20',
        startWeekday: 6
    })

    assert.match(html, /28 Dec – 2 Jan/)
})

test('an empty or single-week history shows no ribbon', () => {
    assert.doesNotMatch(renderActivity([]), /role="slider"/)
    assert.doesNotMatch(renderActivity([[2, 2]]), /role="slider"/)
})
