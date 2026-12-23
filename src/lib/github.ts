import type {
    GitHubContributionCalendar,
    GitHubContributionDay,
    GitHubRepoSummary,
    GitHubSnapshot
} from '@/types'

type FetchLike = typeof fetch
type Clock = () => Date

const GITHUB_LOGIN = 'Yahiro025'
const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql'
const CACHE_TTL_MS = 10 * 60 * 1000
const FETCH_TIMEOUT_MS = 5000
const DAY_MS = 24 * 60 * 60 * 1000

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

const stringField = (record: Record<string, unknown>, key: string) =>
    typeof record[key] === 'string' ? record[key] : null

const countField = (record: Record<string, unknown>, key: string): number | null => {
    const value = record[key]

    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

// A real calendar date, not just the ISO shape: 2026-02-30 must not reach the page.
const isCalendarDate = (value: string): boolean => {
    const match = ISO_DATE.exec(value)

    if (!match) return false

    const year = Number(match[1])
    const month = Number(match[2])
    const dayOfMonth = Number(match[3])
    const date = new Date(Date.UTC(year, month - 1, dayOfMonth))

    // Date.UTC maps years 0-99 to 1900-1999, so undo that before comparing.
    if (year < 100) date.setUTCFullYear(year)

    return date.getUTCFullYear() === year
        && date.getUTCMonth() === month - 1
        && date.getUTCDate() === dayOfMonth
}

const SNAPSHOT_QUERY = `query ($login: String!) {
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
}`

// A Map, not an object literal: a lookup like `levels['toString']` must miss, not return a prototype method.
const CONTRIBUTION_LEVELS = new Map<string, number>([
    ['NONE', 0],
    ['FIRST_QUARTILE', 1],
    ['SECOND_QUARTILE', 2],
    ['THIRD_QUARTILE', 3],
    ['FOURTH_QUARTILE', 4]
])

interface RepoWithHomepage extends GitHubRepoSummary {
    homepage: string | null
}

interface ParsedSnapshot {
    login: string
    publicRepos: number
    totalContributions: number
    contributions: GitHubContributionCalendar
    repos: GitHubRepoSummary[]
}

// One start date plus [count, level] pairs keeps page props small. Days stay in calendar order, and the
// UTC weekday of day N is (startWeekday + N) % 7, so partial first/last weeks keep their real rows.
const parseCalendar = (weeksValue: unknown): GitHubContributionCalendar | null => {
    if (!Array.isArray(weeksValue) || weeksValue.length === 0) return null

    const days: GitHubContributionDay[] = []
    let startDate: string | null = null
    let startWeekday = 0
    let previousDate: string | null = null

    for (const [weekIndex, weekValue] of weeksValue.entries()) {
        if (!isRecord(weekValue) || !Array.isArray(weekValue.contributionDays)) return null

        const weekDays = weekValue.contributionDays

        if (weekDays.length === 0 || weekDays.length > 7) return null

        for (const [dayIndex, dayValue] of weekDays.entries()) {
            if (!isRecord(dayValue)) return null

            const date = stringField(dayValue, 'date')
            const count = countField(dayValue, 'contributionCount')
            const level = CONTRIBUTION_LEVELS.get(stringField(dayValue, 'contributionLevel') ?? '')

            if (!date || !isCalendarDate(date) || count === null || level === undefined) return null

            const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()

            if (previousDate) {
                if (Date.parse(date) - Date.parse(previousDate) !== DAY_MS) return null
            } else {
                startDate = date
                startWeekday = weekday

                // The first week ends on Saturday, so it cannot hold more days than remain in that week.
                if (weekDays.length > 7 - weekday) return null
            }

            // Every later week starts on Sunday, which is what makes fixed seven-day columns exact.
            if (weekIndex > 0 && dayIndex === 0 && weekday !== 0) return null

            days.push([count, level])
            previousDate = date
        }
    }

    return startDate ? { startDate, startWeekday, days } : null
}

// GraphQL can answer HTTP 200 with an `errors` array next to partial data, so every level is checked.
// Anything unexpected returns null, and the caller keeps the last good page instead of publishing a fake zero.
const parseGraphQLSnapshot = (body: unknown): ParsedSnapshot | null => {
    if (!isRecord(body) || body.errors !== undefined || !isRecord(body.data)) return null

    const user = body.data.user

    if (!isRecord(user)) return null

    const login = stringField(user, 'login')

    if (!login) return null

    const repositories = user.repositories

    if (!isRecord(repositories) || !Array.isArray(repositories.nodes)) return null

    const publicRepositories = user.publicRepositories

    if (!isRecord(publicRepositories)) return null

    const publicRepos = countField(publicRepositories, 'totalCount')

    if (publicRepos === null) return null

    const repos: RepoWithHomepage[] = []

    for (const repoValue of repositories.nodes) {
        if (!isRecord(repoValue) || repoValue.isArchived === true || repoValue.isFork === true) continue

        const name = stringField(repoValue, 'name')
        const url = stringField(repoValue, 'url')
        const pushedAt = stringField(repoValue, 'pushedAt')

        if (!name || !url || !pushedAt || Number.isNaN(Date.parse(pushedAt))) continue

        repos.push({
            name,
            url,
            homepage: stringField(repoValue, 'homepageUrl'),
            language: isRecord(repoValue.primaryLanguage) ? stringField(repoValue.primaryLanguage, 'name') : null,
            description: stringField(repoValue, 'description'),
            pushedAt
        })
    }

    // Curate first, slice second: truncating before the filter would hide real projects behind empty repos.
    const curatedRepos = repos
        .filter(repo => Boolean(repo.description || repo.homepage || repo.language)
            && !/^fork of /i.test(repo.description ?? '')
            && repo.name.toLowerCase() !== login.toLowerCase())
        .slice(0, 6)
        .map(({ homepage, ...repo }) => repo)

    const collection = user.contributionsCollection

    if (!isRecord(collection) || !isRecord(collection.contributionCalendar)) return null

    const calendar = collection.contributionCalendar
    const totalContributions = countField(calendar, 'totalContributions')
    const contributions = parseCalendar(calendar.weeks)

    if (totalContributions === null || !contributions) return null

    return { login, publicRepos, totalContributions, contributions, repos: curatedRepos }
}

let cachedSnapshot: GitHubSnapshot | null = null
let cachedAt = 0

// Only development keeps the in-memory copy: a production refresh must always fetch fresh data.
export const loadGitHubSnapshot = async (
    token = process.env.GITHUB_TOKEN,
    fetchImpl: FetchLike = fetch,
    now: Clock = () => new Date()
): Promise<GitHubSnapshot | null> => {
    const trimmedToken = token?.trim()

    // Checked before the cache: an empty token must never hit the network or reuse a warm entry.
    if (!trimmedToken) return null

    const current = now()
    const nowTime = current.getTime()
    const isDevelopment = process.env.NODE_ENV === 'development'

    // The skew guard stops a backwards clock from freezing the cache forever.
    if (isDevelopment && cachedSnapshot && nowTime >= cachedAt && nowTime - cachedAt < CACHE_TTL_MS) {
        return cachedSnapshot
    }

    try {
        const response = await fetchImpl(GITHUB_GRAPHQL_URL, {
            method: 'POST',
            headers: {
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'Portfolio-App',
                Authorization: `Bearer ${trimmedToken}`
            },
            body: JSON.stringify({ query: SNAPSHOT_QUERY, variables: { login: GITHUB_LOGIN } }),
            // Real and injected fetchers both get a deadline so a hung socket cannot stall the build or ISR.
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
        })

        if (!response.ok) return null

        const parsed = parseGraphQLSnapshot(await response.json())

        if (!parsed) return null

        const snapshot: GitHubSnapshot = { ...parsed, fetchedAt: current.toISOString() }

        if (isDevelopment) {
            cachedSnapshot = snapshot
            cachedAt = nowTime
        }

        return snapshot
    } catch {
        return null
    }
}
