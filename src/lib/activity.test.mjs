import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

        return nextResolve(pathToFileURL(`${resolve(src, specifier.slice(2))}.ts`).href, context)
    },
    load(url, context, nextLoad) {
        if (!url.endsWith('/activity.tsx')) return nextLoad(url, context)

        const source = readFileSync(fileURLToPath(url), 'utf8')
        const { outputText } = ts.transpileModule(source, {
            fileName: 'activity.tsx',
            compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX }
        })

        return { format: 'module', source: outputText, shortCircuit: true }
    }
})

const { Activity } = await import('../components/landing/activity.tsx')

const renderCalendar = (days, options = {}) => {
    const { startWeekday = 3, startDate = '2026-09-16', totalContributions = 15 } =
        typeof options === 'number' ? { startWeekday: options } : options

    return renderToStaticMarkup(createElement(Activity, {
        github: {
            login: 'test',
            publicRepos: 0,
            totalContributions,
            fetchedAt: '2026-09-23T00:00:00.000Z',
            repos: [],
            contributions: { startDate, startWeekday, days }
        }
    }))
}

const svgOf = (html) => html.match(/<svg role="img" aria-label="Contribution calendar:[\s\S]*?<\/svg>/)?.[0]

const pathPoints = (svg) => [...svg.matchAll(/<path[^>]*d="([^"]*)"[^>]*>/g)]
    .map(([, d]) => [...d.matchAll(/M(\d+),(\d+)h0/g)].map(([, x, y]) => [Number(x), Number(y)]))

test('calendar places days and levels correctly across a partial first week', () => {
    const startWeekday = 3
    const days = [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [0, 0], [3, 3], [2, 2]]
    const html = renderCalendar(days, { startWeekday })
    const svg = svgOf(html)

    assert.ok(svg)
    assert.match(svg, /stroke-width="10"/)
    assert.match(svg, /stroke-linecap="square"/)

    // Five per-level grouped paths keep the compact M<x>,<y>h0 geometry.
    const dValues = [...svg.matchAll(/<path[^>]*d="([^"]*)"[^>]*>/g)].map(([, d]) => d)
    assert.equal(dValues.length, 5)
    for (const d of dValues) assert.match(d, /^(M\d+,\d+h0)*$/)

    // Positions are derived from the dates: Wednesday through Saturday, then Sunday through Wednesday.
    assert.deepEqual(pathPoints(svg), [
        [[5, 44], [18, 18]],
        [[5, 57]],
        [[5, 70], [18, 44]],
        [[5, 83], [18, 31]],
        [[18, 5]]
    ])

    const tones = [...svg.matchAll(/<path[^>]*(?:class|stroke)="([^"]+)"[^>]*>/g)].map(([, tone]) => tone)
    assert.equal(tones.length, 5)
    assert.equal(new Set(tones).size, 5)
})

test('calendar keeps an accessible summary inside a keyboard-scrollable region', () => {
    const html = renderCalendar([[2, 2]], { totalContributions: 15 })

    assert.match(html, /role="region"[^>]*aria-label="Contribution calendar"/)
    assert.match(html, /tabindex="0"/i)
    assert.match(html, /aria-label="Contribution calendar: 15 contributions in the last year"/)
})

test('a full contribution year keeps its calendar markup compact', () => {
    const html = renderCalendar(Array.from({ length: 366 }, () => [1, 1]))
    const svg = svgOf(html)

    assert.ok(svg)
    assert.ok(Buffer.byteLength(svg) < 6000)
    assert.equal(pathPoints(svg).flat().length, 366)
})

test('month labels include a new year in the final partial week', () => {
    // Saturday 20 December through Friday 2 January ends in the first week of the new year.
    const html = renderCalendar(Array.from({ length: 14 }, () => [1, 1]), {
        startDate: '2025-12-20',
        startWeekday: 6
    })

    assert.match(svgOf(html), />Dec<\/text>/)
    assert.match(svgOf(html), />Jan<\/text>/)
})

test('weekday hints and a Less/More legend describe the calendar', () => {
    const html = renderCalendar([[0, 0], [4, 4]])

    assert.match(html, /Mon/)
    assert.match(html, /Fri/)
    assert.match(html, /Less/)
    assert.match(html, /More/)
})

test('an empty contribution calendar has no empty scroll region', () => {
    const html = renderCalendar([])

    assert.doesNotMatch(html, /aria-label="Contribution calendar"/)
    assert.doesNotMatch(html, /Less/)
    assert.doesNotMatch(html, /More/)
})
