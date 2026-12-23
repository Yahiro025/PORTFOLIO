import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { PDFDocument, PDFName } from 'pdf-lib'

import { renderResume, totalsLine } from './resume.ts'

const asset = name => readFileSync(new URL(`../assets/resume/${name}`, import.meta.url))

test('dates the totals in Manila time', () => {
    assert.equal(
        totalsLine({ prCount: 80, repoCount: 50, date: new Date('2026-12-31T17:00:00Z') }),
        '80 merged pull requests across 50 upstream repositories (as of 1 Jan 2027)'
    )
})

test('draws the totals onto the one-page template', async () => {
    const template = asset('template.pdf')
    const output = await renderResume(template, asset('Carlito-Bold.ttf'), { prCount: 80, repoCount: 50, date: new Date() })

    const fonts = async bytes => (await PDFDocument.load(bytes)).getPage(0).node.Resources().lookup(PDFName.of('Font')).keys().length

    assert.equal((await PDFDocument.load(output)).getPageCount(), 1)
    assert.equal(await fonts(output), await fonts(template) + 1)
    // A subsetted font passes every structural check yet renders blank glyphs; the full one is far larger.
    assert.ok(output.length > template.length + 200_000)
})
