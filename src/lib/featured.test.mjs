import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { pickFeatured } from './featured.ts'

registerHooks({
    resolve: (specifier, context, next) => next(
        specifier.startsWith('@/') ? new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href : specifier,
        context
    )
})

const { FEATURED_PULL_REQUESTS, openSource } = await import('../constants/folio.ts')

const repo = (id, ...numbers) => ({ id, project: id, repo: `a/${id}`, stars: 1, area: '', prs: numbers.map(number => ({ number, title: id, url: '', mergedAt: '' })) })
const ids = rows => rows.map(({ repo, pr }) => `${repo.id}#${pr.number}`)

test('keeps the chosen order and pull request, not the latest one', () => {
    assert.deepEqual(ids(pickFeatured([repo('a', 9, 1), repo('b', 2)], [{ id: 'b', number: 2 }, { id: 'a', number: 1 }])), ['b#2', 'a#1'])
})

test('replaces a missing choice without repeating a repository', () => {
    const rows = pickFeatured([repo('a', 1), repo('b', 2), repo('c', 3)], [{ id: 'gone', number: 1 }, { id: 'a', number: 1 }])
    assert.deepEqual(ids(rows), ['a#1', 'b#2'])
    assert.deepEqual(ids(pickFeatured([repo('a', 5)], [{ id: 'a', number: 4 }, { id: 'x', number: 1 }])), ['a#5'])
    assert.deepEqual(pickFeatured([], [{ id: 'a', number: 1 }]), [])
})

test('every shipped choice exists in the curated data', () => {
    assert.deepEqual(ids(pickFeatured(openSource, FEATURED_PULL_REQUESTS)), FEATURED_PULL_REQUESTS.map(({ id, number }) => `${id}#${number}`))
})
