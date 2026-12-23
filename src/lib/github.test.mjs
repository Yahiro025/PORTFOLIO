import assert from 'node:assert/strict'
import test from 'node:test'

import { loadGitHubSnapshot } from './github.ts'

// Never pass `undefined` as the token: it falls back to process.env.GITHUB_TOKEN.
const TOKEN = 'test-token'
const NOW = '2026-10-01T00:00:00.000Z'
const DAY_MS = 24 * 60 * 60 * 1000

const jsonResponse = (value, status = 200) => new Response(
    JSON.stringify(value),
    { status, headers: { 'Content-Type': 'application/json' } }
)

const day = (date, contributionCount, contributionLevel) => ({ date, contributionCount, contributionLevel })
const week = (...days) => ({ contributionDays: days })

const repo = (overrides = {}) => ({
    name: 'ScholarAid',
    url: 'https://github.com/Yahiro025/ScholarAid',
    homepageUrl: 'https://scholar-aid-rho.vercel.app',
    primaryLanguage: { name: 'TypeScript' },
    description: 'Scholarship matcher',
    pushedAt: '2026-05-20T14:43:41Z',
    isArchived: false,
    isFork: false,
    ...overrides
})

const WEEKS = [
    week(
        day('2026-09-13', 0, 'NONE'),
        day('2026-09-14', 3, 'FIRST_QUARTILE'),
        day('2026-09-15', 9, 'FOURTH_QUARTILE'),
        day('2026-09-16', 1, 'SECOND_QUARTILE'),
        day('2026-09-17', 0, 'NONE'),
        day('2026-09-18', 2, 'THIRD_QUARTILE'),
        day('2026-09-19', 4, 'FOURTH_QUARTILE')
    ),
    week(
        day('2026-09-20', 5, 'THIRD_QUARTILE'),
        day('2026-09-21', 1, 'SECOND_QUARTILE')
    )
]

const countDays = weeks => weeks
    .flatMap(item => item.contributionDays)
    .reduce((total, item) => total + item.contributionCount, 0)

const snapshotBody = ({
    login = 'Yahiro025',
    weeks = WEEKS,
    totalContributions = countDays(weeks),
    repos = [repo()],
    totalCount = 20
} = {}) => ({
    data: {
        user: {
            login,
            publicRepositories: { totalCount },
            repositories: { nodes: repos },
            contributionsCollection: {
                contributionCalendar: { totalContributions, weeks }
            }
        }
    }
})

const fakeFetch = (respond = () => jsonResponse(snapshotBody()), calls = []) => async (input, init) => {
    calls.push({ url: String(input), init })

    return respond(init)
}

const withNodeEnv = async (value, run) => {
    const previous = process.env.NODE_ENV
    process.env.NODE_ENV = value

    try {
        return await run()
    } finally {
        process.env.NODE_ENV = previous
    }
}

test('collapses profile, public repositories, and the contribution calendar into one GraphQL request', async () => {
    const calls = []
    const snapshot = await loadGitHubSnapshot(TOKEN, fakeFetch(undefined, calls), () => new Date(NOW))

    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://api.github.com/graphql')
    assert.equal(calls[0].init.method, 'POST')
    assert.equal(calls[0].init.headers.Authorization, `Bearer ${TOKEN}`)
    assert.equal(JSON.parse(calls[0].init.body).variables.login, 'Yahiro025')

    assert.equal(snapshot?.login, 'Yahiro025')
    assert.equal(snapshot?.publicRepos, 20)
    assert.equal(snapshot?.totalContributions, 25)
    assert.deepEqual(snapshot?.repos, [{
        name: 'ScholarAid',
        url: 'https://github.com/Yahiro025/ScholarAid',
        language: 'TypeScript',
        description: 'Scholarship matcher',
        pushedAt: '2026-05-20T14:43:41Z'
    }])
    assert.deepEqual(snapshot?.contributions, {
        startDate: '2026-09-13',
        startWeekday: 0,
        days: [[0, 0], [3, 1], [9, 4], [1, 2], [0, 0], [2, 3], [4, 4], [5, 3], [1, 2]]
    })
    assert.equal(snapshot?.fetchedAt, NOW)

    // The snapshot monitor greps the serialized page for these exact fields.
    const serialized = JSON.stringify(snapshot)
    assert.match(serialized, /"fetchedAt":"[^"]*"/)
    assert.match(serialized, /"totalContributions":25/)
})

test('sends both repository connections and every rendered field in one GraphQL document', async () => {
    const calls = []

    await loadGitHubSnapshot(TOKEN, fakeFetch(undefined, calls))

    const normalized = JSON.parse(calls[0].init.body).query.replace(/\s+/g, ' ').trim()

    assert.equal(calls.length, 1)

    const expected = `query ($login: String!) {
        user(login: $login) {
            login
            publicRepositories: repositories(first: 1, privacy: PUBLIC, ownerAffiliations: OWNER) {
                totalCount
            }
            repositories(first: 12, privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false, isArchived: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
                nodes {
                    name
                    url
                    homepageUrl
                    primaryLanguage { name }
                    description
                    pushedAt
                    isArchived
                    isFork
                }
            }
            contributionsCollection {
                contributionCalendar {
                    totalContributions
                    weeks { contributionDays { date contributionCount contributionLevel } }
                }
            }
        }
    }`.replace(/\s+/g, ' ').trim()

    assert.equal(normalized, expected)
})

test('keeps a partial first week aligned to its real UTC weekday', async () => {
    const weeks = [
        week(
            day('2025-12-31', 1, 'FIRST_QUARTILE'),
            day('2026-01-01', 0, 'NONE'),
            day('2026-01-02', 2, 'SECOND_QUARTILE'),
            day('2026-01-03', 0, 'NONE')
        ),
        week(
            day('2026-01-04', 0, 'NONE'),
            day('2026-01-05', 2, 'SECOND_QUARTILE'),
            day('2026-01-06', 4, 'THIRD_QUARTILE'),
            day('2026-01-07', 0, 'NONE'),
            day('2026-01-08', 1, 'FIRST_QUARTILE'),
            day('2026-01-09', 3, 'SECOND_QUARTILE'),
            day('2026-01-10', 0, 'NONE')
        )
    ]
    const snapshot = await loadGitHubSnapshot(
        TOKEN,
        fakeFetch(() => jsonResponse(snapshotBody({ weeks }))),
        () => new Date(NOW)
    )
    const calendar = snapshot?.contributions

    assert.equal(calendar?.days.length, 11)
    assert.equal(calendar?.startWeekday, 3)
    assert.deepEqual(calendar?.days[0], [1, 1])

    // Day N is startDate + N days, and its UTC weekday is (startWeekday + N) % 7.
    const start = Date.parse(calendar.startDate)

    calendar.days.forEach((_, index) => {
        assert.equal(new Date(start + index * DAY_MS).getUTCDay(), (calendar.startWeekday + index) % 7)
    })
})

test('returns null for malformed counts, dates, weeks, or repositories', async t => {
    const cases = [
        ['negative total contributions', { totalContributions: -42 }],
        ['fractional total contributions', { totalContributions: 1.5 }],
        ['negative public repositories', { totalCount: -99 }],
        ['missing public repository count', { totalCount: null }],
        ['negative day count', { weeks: [week(day('2026-09-13', -7, 'NONE'))] }],
        ['fractional day count', { weeks: [week(day('2026-09-13', 2.5, 'NONE'))] }],
        ['non-ISO date', { weeks: [week(day('not-a-date', 1, 'NONE'))] }],
        ['impossible calendar date', { weeks: [week(day('2026-02-30', 1, 'NONE'))] }],
        ['empty week', { weeks: [week()] }],
        ['nine-day week', { weeks: [week(...Array.from({ length: 9 }, (_, index) => day(`2026-09-${String(13 + index).padStart(2, '0')}`, 1, 'NONE')))] }],
        ['non-consecutive week days', { weeks: [week(day('2026-09-13', 1, 'NONE'), day('2026-09-15', 1, 'NONE'))] }],
        ['gap between weeks', { weeks: [week(day('2026-09-13', 1, 'NONE')), week(day('2026-09-20', 1, 'NONE'))] }],
        ['later week does not start on Sunday', { weeks: [week(day('2026-09-13', 1, 'NONE')), week(day('2026-09-14', 1, 'NONE'))] }],
        ['first week runs past Saturday', { weeks: [week(...Array.from({ length: 5 }, (_, index) => day(`2026-09-${String(16 + index).padStart(2, '0')}`, 1, 'NONE')))] }],
        ['no weeks', { weeks: [] }],
        ['repositories missing', { repos: null }]
    ]

    for (const [name, overrides] of cases) {
        await t.test(name, async () => {
            assert.equal(await loadGitHubSnapshot(TOKEN, fakeFetch(() => jsonResponse(snapshotBody(overrides)))), null)
        })
    }
})

test('returns null instead of a fake zero when the GraphQL response is unusable', async t => {
    const cases = [
        ['HTTP 401', () => jsonResponse({ message: 'Bad credentials' }, 401)],
        ['HTTP 500 with a valid snapshot', () => jsonResponse(snapshotBody(), 500)],
        // GraphQL can return partial data next to errors; the errors alone must reject it.
        ['errors array next to valid data', () => jsonResponse({ ...snapshotBody(), errors: [{ message: 'API rate limit exceeded' }] })],
        ['user is null', () => jsonResponse({ data: { user: null } })],
        ['unknown contribution level', () => jsonResponse(snapshotBody({ weeks: [week(day('2026-09-13', 1, 'FIFTH_QUARTILE'))] }))],
        ['level named like an Object prototype key', () => jsonResponse(snapshotBody({ weeks: [week(day('2026-09-13', 1, 'toString'))] }))],
        ['network error', () => Promise.reject(new TypeError('fetch failed'))],
        ['timeout', () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))],
        ['abort', () => Promise.reject(new DOMException('The operation was aborted', 'AbortError'))]
    ]

    for (const [name, respond] of cases) {
        await t.test(name, async () => {
            assert.equal(await loadGitHubSnapshot(TOKEN, fakeFetch(respond)), null)
        })
    }
})

test('attaches a 5000ms AbortSignal to injected fetch calls', async () => {
    const originalTimeout = AbortSignal.timeout
    const delays = []
    let signal

    AbortSignal.timeout = milliseconds => {
        delays.push(milliseconds)

        return originalTimeout.call(AbortSignal, milliseconds)
    }

    try {
        await loadGitHubSnapshot(TOKEN, async (input, init) => {
            signal = init?.signal

            return jsonResponse(snapshotBody())
        })
    } finally {
        AbortSignal.timeout = originalTimeout
    }

    assert.ok(signal instanceof AbortSignal)
    assert.deepEqual(delays, [5000])
})

test('returns null without any request for an empty or whitespace token', async () => {
    for (const token of ['', '   ']) {
        const calls = []

        assert.equal(await loadGitHubSnapshot(token, fakeFetch(undefined, calls)), null)
        assert.equal(calls.length, 0)
    }
})

test('trims the token used for Authorization', async () => {
    const calls = []

    await loadGitHubSnapshot('  test-token  ', fakeFetch(undefined, calls))

    assert.equal(calls[0].init.headers.Authorization, 'Bearer test-token')
})

test('curates repositories before slicing to the six rendered repos', async () => {
    const repos = [
        repo({ name: 'Yahiro025', description: 'Profile README' }),
        repo({ name: 'empty-repo', description: null, homepageUrl: null, primaryLanguage: null }),
        repo({ name: 'fork-copy', description: 'Fork of someone/else' }),
        repo({ name: 'archived-repo', isArchived: true }),
        repo({ name: 'forked-repo', isFork: true }),
        ...Array.from({ length: 8 }, (_, index) => repo({ name: `real-${index}`, description: `Project ${index}` }))
    ]
    const snapshot = await loadGitHubSnapshot(
        TOKEN,
        fakeFetch(() => jsonResponse(snapshotBody({ repos, totalCount: 42 }))),
        () => new Date(NOW)
    )

    assert.equal(snapshot?.publicRepos, 42)
    assert.deepEqual(snapshot?.repos.map(item => item.name), ['real-0', 'real-1', 'real-2', 'real-3', 'real-4', 'real-5'])
})

test('uses the in-memory cache only in development, with a clock-skew guard', async () => {
    // A fresh module instance keeps this test independent of cache state left by other tests.
    const { loadGitHubSnapshot: loadFresh } = await import('./github.ts?cache-isolation')
    const calls = []
    const fetchImpl = fakeFetch(undefined, calls)
    const at = minutes => () => new Date(Date.parse(NOW) + minutes * 60 * 1000)

    await withNodeEnv('development', async () => {
        const warm = await loadFresh(TOKEN, fetchImpl, at(0))

        assert.ok(warm)
        assert.equal(await loadFresh('', fetchImpl, at(1)), null)
        assert.equal(await loadFresh('   ', fetchImpl, at(2)), null)
        assert.equal(calls.length, 1)
        assert.equal((await loadFresh(TOKEN, fetchImpl, at(3))).fetchedAt, warm.fetchedAt)
        assert.equal(calls.length, 1)
    })

    await withNodeEnv('production', async () => {
        const first = await loadFresh(TOKEN, fetchImpl, at(20))
        const second = await loadFresh(TOKEN, fetchImpl, at(21))

        assert.equal(calls.length, 3)
        assert.notEqual(first.fetchedAt, second.fetchedAt)
    })

    await withNodeEnv('development', async () => {
        // If production had written a cache entry, at(22) would hit the one from at(21).
        assert.ok(await loadFresh(TOKEN, fetchImpl, at(22)))
        assert.equal(calls.length, 4)

        // The clock moved backwards: the cached entry must not be served forever.
        assert.ok(await loadFresh(TOKEN, fetchImpl, at(21)))
        assert.equal(calls.length, 5)
    })
})
