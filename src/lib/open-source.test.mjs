import assert from 'node:assert/strict'
import test from 'node:test'

import { joinNames } from './utils.ts'
import { formatPeriod, formatStarTotal, loadOpenSource, tidyTitle } from './open-source.ts'

const TOKEN = 'test-token'

const pr = ({ repo = 'acme/widget', stars = 500, isPrivate = false, language = 'Go', ...overrides } = {}) => ({
    number: 1,
    title: 'fix(core): keep the thing',
    url: `https://github.com/${repo}/pull/${overrides.number ?? 1}`,
    mergedAt: '2026-12-01T10:00:00Z',
    authorAssociation: 'CONTRIBUTOR',
    repository: {
        name: repo.split('/')[1],
        nameWithOwner: repo,
        stargazerCount: stars,
        isPrivate,
        owner: { login: repo.split('/')[0] },
        primaryLanguage: language ? { name: language } : null
    },
    ...overrides
})

const body = (nodes, { totalCount = nodes.length, endCursor = null, errors } = {}) => ({
    data: { user: { pullRequests: { totalCount, pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } } },
    ...(errors && { errors })
})

const respond = (value, status = 200) => new Response(JSON.stringify(value), { status })
const load = (value, curated = []) => loadOpenSource(curated, TOKEN, async () => respond(value))

test('builds repositories from merged pull requests, sorted by stars then newest first', async () => {
    const snapshot = await load(body([
        pr({ number: 1, mergedAt: '2026-11-01T00:00:00Z' }),
        pr({ number: 2, mergedAt: '2026-12-01T00:00:00Z' }),
        pr({ repo: 'big/lib', stars: 9000, language: null })
    ]))

    assert.deepEqual(snapshot.contributions.map(item => item.repo), ['big/lib', 'acme/widget'])
    assert.deepEqual(snapshot.contributions[1].prs.map(item => item.number), [2, 1])
    assert.equal(snapshot.contributions[1].id, 'acme-widget')
    assert.equal(snapshot.contributions[1].area, 'Go')
    assert.equal(snapshot.contributions[0].area, 'Open source')
    assert.equal(snapshot.contributions[0].prs[0].title, 'Keep the thing')
    assert.deepEqual(
        [snapshot.prCount, snapshot.repoCount, snapshot.stars, snapshot.period],
        [3, 2, '10k', 'Nov–Dec 2026']
    )
    // Next.js rejects undefined values in page props.
    assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot)
    assert.ok(!('points' in snapshot.contributions[0].prs[0]))
})

test('excludes own, private, team, and class repositories but keeps established ones', async () => {
    const snapshot = await load(body([
        pr({ repo: 'Yahiro025/mine', stars: 900 }),
        pr({ repo: 'acme/secret', isPrivate: true }),
        pr({ repo: 'friend/school', stars: 1, authorAssociation: 'COLLABORATOR' }),
        pr({ repo: 'class/task', stars: 0, authorAssociation: 'MEMBER' }),
        pr({ repo: 'tiny/upstream', stars: 6 }),
        pr({ repo: 'hotwired/turbo', stars: 7412, authorAssociation: 'COLLABORATOR' })
    ]))

    assert.deepEqual(snapshot.contributions.map(item => item.repo), ['hotwired/turbo', 'tiny/upstream'])
})

test('curated copy overrides titles, never the live stars or the set of pull requests', async () => {
    const curated = [{
        id: 'widget',
        project: 'Widget!',
        repo: 'Acme/Widget',
        stars: 1,
        area: 'Nice area',
        prs: [
            { number: 1, title: 'Nice title', url: 'https://x.test', mergedAt: '2020-01-01', points: ['Why'] },
            { number: 99, title: 'Not on GitHub', url: 'https://x.test', mergedAt: '2020-01-01' }
        ]
    }]
    const { contributions } = await load(body([pr(), pr({ number: 2 })]), curated)

    assert.equal(contributions[0].id, 'widget')
    assert.equal(contributions[0].area, 'Nice area')
    assert.equal(contributions[0].stars, 500)
    assert.deepEqual(contributions[0].prs.map(item => item.number), [1, 2])
    assert.equal(contributions[0].prs[0].title, 'Nice title')
    assert.equal(contributions[0].prs[0].mergedAt, '2026-12-01')
    assert.deepEqual(contributions[0].prs[0].points, ['Why'])
})

test('follows every page', async () => {
    const cursors = []
    const snapshot = await loadOpenSource([], TOKEN, async (_, init) => {
        const { after } = JSON.parse(init.body).variables
        cursors.push(after)

        return respond(after === null
            ? body([pr({ number: 1 })], { totalCount: 2, endCursor: 'next' })
            : body([pr({ number: 2 })], { totalCount: 2 }))
    })

    assert.deepEqual(cursors, [null, 'next'])
    assert.equal(snapshot.prCount, 2)
})

test('skips pull requests in organizations that forbid the token', async t => {
    t.mock.method(console, 'warn', () => {})
    const snapshot = await load(body([pr(), null], { errors: [{ type: 'FORBIDDEN', message: 'token lifetime' }] }))

    assert.equal(snapshot.prCount, 1)
})

test('returns null instead of an incomplete list', async t => {
    const cases = {
        'HTTP error': () => respond(body([pr()]), 502),
        'rate limit error': () => respond(body([pr()], { errors: [{ type: 'RATE_LIMITED' }] })),
        'short read': () => respond(body([pr()], { totalCount: 5 })),
        'malformed node': () => respond(body([pr(), pr({ mergedAt: 'soon' })])),
        'no upstream work': () => respond(body([])),
        'missing user': () => respond({ data: { user: null } }),
        'network error': () => Promise.reject(new TypeError('fetch failed'))
    }

    for (const [name, reply] of Object.entries(cases)) {
        await t.test(name, async () => assert.equal(await loadOpenSource([], TOKEN, async () => reply()), null))
    }

    assert.equal(await loadOpenSource([], '  ', () => assert.fail('no request without a token')), null)
})

test('tidies GitHub titles', () => {
    assert.equal(tidyTitle('fix(a,b)!: keep it'), 'Keep it')
    assert.equal(tidyTitle('[AI] fix(schedules): don\'t hide'), 'Don’t hide')
    assert.equal(tidyTitle('BUG: Measure text'), 'Measure text')
    assert.equal(tidyTitle('Honor lineBreak: false when set'), 'Honor lineBreak: false when set')
    assert.equal(tidyTitle('[WIP]'), '[WIP]')
})

test('joins project names for prose', () => {
    assert.equal(joinNames([]), '')
    assert.equal(joinNames(['A']), 'A')
    assert.equal(joinNames(['A', 'B', 'C']), 'A, B and C')
})

test('formats the period and star total', () => {
    assert.equal(formatPeriod(['2026-12-01', '2026-09-11']), 'Sept–Dec 2026')
    assert.equal(formatPeriod(['2026-12-01']), 'Dec 2026')
    assert.equal(formatPeriod(['2027-01-02', '2026-09-11']), 'Sept 2026 – Jan 2027')
    assert.equal(formatStarTotal(873282), '873k')
    assert.equal(formatStarTotal(999600), '1.00M')
    assert.equal(formatStarTotal(42), '42')
})
