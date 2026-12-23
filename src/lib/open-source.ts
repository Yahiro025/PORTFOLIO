import type { OpenSourceContribution, OpenSourcePullRequest, OpenSourceSnapshot } from '@/types'

type FetchLike = typeof fetch

const GITHUB_LOGIN = 'Yahiro025'
const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql'
// A page of 100 pull requests takes GitHub up to about four seconds.
const FETCH_TIMEOUT_MS = 15000
const MAX_PAGES = 20

// Team and class repositories list the author as a collaborator, upstream ones do not. The star floor
// keeps an upstream project's pull requests if its maintainers later grant commit access.
const INSIDER = new Set(['OWNER', 'MEMBER', 'COLLABORATOR'])
const ESTABLISHED_STARS = 100

const PULL_REQUESTS_QUERY = `query ($login: String!, $after: String) {
    user(login: $login) {
        pullRequests(states: MERGED, first: 100, after: $after, orderBy: { field: CREATED_AT, direction: DESC }) {
            totalCount
            pageInfo { hasNextPage endCursor }
            nodes {
                number
                title
                url
                mergedAt
                authorAssociation
                repository {
                    name
                    nameWithOwner
                    stargazerCount
                    isPrivate
                    owner { login }
                    primaryLanguage { name }
                }
            }
        }
    }
}`

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

interface MergedPullRequest extends OpenSourcePullRequest {
    repo: string
    repoName: string
    stars: number
    language: string | null
    owner: string
    insider: boolean
    isPrivate: boolean
}

interface Page {
    totalCount: number
    nextCursor: string | null
    // Null marks a pull request in an organization that refuses this token.
    nodes: (MergedPullRequest | null)[]
}

const parsePullRequest = (value: unknown): MergedPullRequest | null => {
    if (!isRecord(value) || !isRecord(value.repository) || !isRecord(value.repository.owner)) return null

    const { number, title, url, mergedAt, authorAssociation, repository } = value
    const { name, nameWithOwner, stargazerCount, isPrivate, owner, primaryLanguage } = repository

    if (!isCount(number) || number === 0 || !isText(title) || !isText(url) || !url.startsWith('https://')) return null
    if (!isText(mergedAt) || Number.isNaN(Date.parse(mergedAt)) || !isText(authorAssociation)) return null
    if (!isText(name) || !isText(nameWithOwner) || !isCount(stargazerCount) || typeof isPrivate !== 'boolean') return null
    if (!isRecord(owner) || !isText(owner.login)) return null

    return {
        number,
        title,
        url,
        mergedAt,
        repo: nameWithOwner,
        repoName: name,
        stars: stargazerCount,
        language: isRecord(primaryLanguage) && isText(primaryLanguage.name) ? primaryLanguage.name : null,
        owner: owner.login,
        insider: INSIDER.has(authorAssociation),
        isPrivate
    }
}

// An organization can forbid the token, which nulls its nodes and adds FORBIDDEN errors next to good data.
// Those nodes are skipped. Every other error, or a node that is malformed, rejects the whole page.
const parsePage = (body: unknown): Page | null => {
    if (!isRecord(body) || !isRecord(body.data) || !isRecord(body.data.user)) return null

    if (body.errors !== undefined) {
        if (!Array.isArray(body.errors)) return null
        if (!body.errors.every(error => isRecord(error) && error.type === 'FORBIDDEN')) return null
    }

    const connection = body.data.user.pullRequests

    if (!isRecord(connection) || !isCount(connection.totalCount) || !Array.isArray(connection.nodes)) return null
    if (!isRecord(connection.pageInfo)) return null

    const { hasNextPage, endCursor } = connection.pageInfo

    if (typeof hasNextPage !== 'boolean' || (hasNextPage && !isText(endCursor))) return null

    const nodes: Page['nodes'] = []

    for (const node of connection.nodes) {
        if (node === null) {
            nodes.push(null)
            continue
        }

        const pullRequest = parsePullRequest(node)

        if (!pullRequest) return null
        nodes.push(pullRequest)
    }

    return { totalCount: connection.totalCount, nextCursor: hasNextPage ? endCursor as string : null, nodes }
}

// "fix(core): keep x" and "[AI] Keep x" both read as "Keep x" on the page.
export const tidyTitle = (title: string): string => {
    const text = title
        .trim()
        .replace(/^\[[^\]]*\]\s*/, '')
        .replace(/^[A-Za-z]\w*(?:\([^)]*\))?!?:\s+/, '')
        .replace(/'/g, '’')
        || title.trim()

    return text.charAt(0).toUpperCase() + text.slice(1)
}

const isUpstream = (pr: MergedPullRequest): boolean =>
    !pr.isPrivate
    && pr.owner.toLowerCase() !== GITHUB_LOGIN.toLowerCase()
    && (!pr.insider || pr.stars >= ESTABLISHED_STARS)

// GitHub decides which pull requests exist, their dates and stars; `curated` only adds nicer copy.
const buildContributions = (
    pullRequests: MergedPullRequest[],
    curated: OpenSourceContribution[]
): OpenSourceContribution[] => {
    const copy = new Map(curated.map(item => [item.repo.toLowerCase(), item]))
    const repos = new Map<string, OpenSourceContribution>()

    for (const pr of [...pullRequests].sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt))) {
        const key = pr.repo.toLowerCase()
        const known = copy.get(key)
        const knownPr = known?.prs.find(item => item.number === pr.number)
        let repo = repos.get(key)

        if (!repo) {
            repo = {
                id: known?.id ?? key.replace(/[^a-z0-9]+/g, '-'),
                project: known?.project ?? pr.repoName,
                repo: pr.repo,
                stars: pr.stars,
                area: known?.area ?? pr.language ?? 'Open source',
                prs: []
            }
            repos.set(key, repo)
        }

        repo.prs.push({
            number: pr.number,
            title: knownPr?.title ?? tidyTitle(pr.title),
            url: pr.url,
            mergedAt: pr.mergedAt.slice(0, 10),
            ...(knownPr?.points && { points: knownPr.points })
        })
    }

    return [...repos.values()].sort((a, b) => b.stars - a.stars || a.repo.localeCompare(b.repo))
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']

export const formatPeriod = (dates: string[]): string => {
    const sorted = [...dates].sort()
    const [startYear, startMonth] = sorted[0].split('-')
    const [endYear, endMonth] = sorted[sorted.length - 1].split('-')
    const start = MONTHS[Number(startMonth) - 1]
    const end = MONTHS[Number(endMonth) - 1]

    if (startYear !== endYear) return `${start} ${startYear} – ${end} ${endYear}`

    return start === end ? `${start} ${startYear}` : `${start}–${end} ${startYear}`
}

export const formatStarTotal = (stars: number): string => {
    if (stars < 1000) return String(stars)

    const thousands = Math.round(stars / 1000)

    return thousands < 1000 ? `${thousands}k` : `${(stars / 1_000_000).toFixed(2)}M`
}

export const summarize = (contributions: OpenSourceContribution[]): OpenSourceSnapshot => {
    const pullRequests = contributions.flatMap(repo => repo.prs)

    return {
        contributions,
        prCount: pullRequests.length,
        repoCount: contributions.length,
        stars: formatStarTotal(contributions.reduce((total, repo) => total + repo.stars, 0)),
        period: formatPeriod(pullRequests.map(pr => pr.mergedAt))
    }
}

// Null means "could not read everything"; the caller then keeps the last good page.
export const loadOpenSource = async (
    curated: OpenSourceContribution[],
    token = process.env.GITHUB_TOKEN,
    fetchImpl: FetchLike = fetch
): Promise<OpenSourceSnapshot | null> => {
    const trimmedToken = token?.trim()

    if (!trimmedToken) return null

    try {
        const nodes: Page['nodes'] = []
        let after: string | null = null

        for (let index = 0; index < MAX_PAGES; index++) {
            const response = await fetchImpl(GITHUB_GRAPHQL_URL, {
                method: 'POST',
                headers: {
                    Accept: 'application/vnd.github+json',
                    'X-GitHub-Api-Version': '2022-11-28',
                    'User-Agent': 'Portfolio-App',
                    Authorization: `Bearer ${trimmedToken}`
                },
                body: JSON.stringify({ query: PULL_REQUESTS_QUERY, variables: { login: GITHUB_LOGIN, after } }),
                signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
            })

            if (!response.ok) return null

            const page = parsePage(await response.json())

            if (!page) return null

            nodes.push(...page.nodes)
            after = page.nextCursor

            if (after) continue
            // A short read would publish a lower count than the real one.
            if (nodes.length < page.totalCount) return null

            const readable = nodes.filter(node => node !== null)

            if (readable.length < nodes.length) {
                console.warn(`[open-source] skipped ${nodes.length - readable.length} pull requests this token cannot read`)
            }

            const contributions = buildContributions(readable.filter(isUpstream), curated)

            return contributions.length > 0 ? summarize(contributions) : null
        }

        return null
    } catch {
        return null
    }
}
