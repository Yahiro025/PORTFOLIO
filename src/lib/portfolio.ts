import type { OpenSourceContribution, OrbitCard, PortfolioItem, ProjectItem } from '@/types'

export interface PortfolioContact {
    email?: string
    linkedin?: string
    github?: string
    x?: string
    xUserId?: string
    resume?: string
    location?: string
    timeZone?: string
}

export interface PortfolioData {
    projects: ProjectItem[]
    openSource: OpenSourceContribution[]
    orbitCards: OrbitCard[]
    contact: PortfolioContact
}

const isFilled = (value: unknown): value is string =>
    typeof value === 'string' && value.trim().length > 0

const isLocalAsset = (value: unknown): value is string =>
    isFilled(value) && value.startsWith('/') && !value.startsWith('//') && !value.includes('://')

const assertHttpsUrl = (value: unknown, label: string): void => {
    if (!isFilled(value)) throw new Error(`${label} is required`)

    let url: URL

    try {
        url = new URL(value)
    } catch {
        throw new Error(`${label} must be a valid HTTPS URL`)
    }

    if (url.protocol !== 'https:' || !url.hostname) throw new Error(`${label} must use HTTPS`)
}

const assertPositiveInteger = (value: unknown, label: string): void => {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
        throw new Error(`${label} must be a positive integer`)
    }
}

export const validatePortfolioItems = (items: PortfolioItem[]): PortfolioItem[] => {
    const ids = new Set<string>()

    for (const item of items) {
        if (!isFilled(item.id)) throw new Error('Portfolio item id is required')
        if (ids.has(item.id)) throw new Error(`Duplicate portfolio item id: ${item.id}`)
        ids.add(item.id)

        if (item.kind === 'project') {
            if (item.liveUrl !== undefined) assertHttpsUrl(item.liveUrl, `Live URL for ${item.id}`)
            if (item.sourceUrl !== undefined) assertHttpsUrl(item.sourceUrl, `Source URL for ${item.id}`)
            if (item.posterUrl !== undefined && !isLocalAsset(item.posterUrl)) {
                throw new Error(`Poster URL must be a local asset: ${item.id}`)
            }
        }

        if (item.kind === 'about' && item.avatarUrl !== undefined) {
            assertHttpsUrl(item.avatarUrl, `Avatar URL for ${item.id}`)
        }

        if (item.kind === 'github' && item.profileUrl !== undefined) {
            assertHttpsUrl(item.profileUrl, `Profile URL for ${item.id}`)
        }

        if (item.kind === 'resume') {
            if (!item.pdfUrl) throw new Error(`Resume PDF URL is required: ${item.id}`)
            assertHttpsUrl(item.sourceUrl, `Resume source URL for ${item.id}`)
            if (!isLocalAsset(item.pdfUrl)) throw new Error(`Resume PDF URL must be a local asset: ${item.id}`)
        }
    }

    return items
}

export const validatePortfolioData = (data: PortfolioData): PortfolioData => {
    validatePortfolioItems(data.projects)

    const ids = new Set(data.projects.map(item => item.id))
    const pullRequests = new Map<string, Set<number>>()

    for (const contribution of data.openSource) {
        if (!isFilled(contribution.id)) throw new Error('Open source id is required')
        if (ids.has(contribution.id)) throw new Error(`Duplicate portfolio id: ${contribution.id}`)
        ids.add(contribution.id)

        if (!Number.isInteger(contribution.stars) || contribution.stars < 0) {
            throw new Error(`Open source stars must be a non-negative integer: ${contribution.id}`)
        }

        const numbers = new Set<number>()

        for (const pr of contribution.prs) {
            assertPositiveInteger(pr.number, `Pull request number for ${contribution.id}`)
            if (numbers.has(pr.number)) throw new Error(`Duplicate pull request number: ${contribution.id}#${pr.number}`)
            numbers.add(pr.number)
            assertHttpsUrl(pr.url, `Pull request URL for ${contribution.id}#${pr.number}`)
        }

        pullRequests.set(contribution.id, numbers)
    }

    const projectIds = new Set(data.projects.map(item => item.id))

    for (const card of data.orbitCards) {
        if (!isFilled(card.id)) throw new Error('Orbit card id is required')
        if (ids.has(card.id)) throw new Error(`Duplicate portfolio id: ${card.id}`)
        ids.add(card.id)

        if (!isFilled(card.label)) throw new Error(`Orbit label is required: ${card.id}`)

        if (!/^\/orbit\/[^/]+\.webp$/.test(card.src)) {
            throw new Error(`Orbit source must be an orbit webp file: ${card.id}`)
        }
        if (card.thumbSrc !== card.src.replace('/orbit/', '/orbit/thumb/')) {
            throw new Error(`Orbit thumbnail must mirror its source: ${card.id}`)
        }

        assertPositiveInteger(card.width, `Orbit width for ${card.id}`)
        assertPositiveInteger(card.height, `Orbit height for ${card.id}`)

        const numbers = pullRequests.get(card.ref)
        const prNumber = card.prNumber

        if (projectIds.has(card.ref)) {
            if (prNumber !== undefined) throw new Error(`Project orbit cards cannot reference a pull request: ${card.id}`)
        } else if (numbers) {
            if (prNumber === undefined || !numbers.has(prNumber)) {
                throw new Error(`Orbit card references an unknown pull request: ${card.id}`)
            }
        } else {
            throw new Error(`Orbit card reference is unknown: ${card.id}`)
        }
    }

    const { contact } = data

    if (contact.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) {
        throw new Error('Contact email must be a valid address')
    }
    if (contact.linkedin !== undefined) assertHttpsUrl(contact.linkedin, 'Contact LinkedIn URL')
    if (contact.github !== undefined) assertHttpsUrl(contact.github, 'Contact GitHub URL')
    if (contact.x !== undefined) assertHttpsUrl(contact.x, 'Contact X URL')
    if (contact.xUserId && !/^\d+$/.test(contact.xUserId)) throw new Error('Contact X user id must be numeric')
    if (contact.resume !== undefined && !isLocalAsset(contact.resume)) {
        throw new Error('Contact resume must be a local asset')
    }

    return data
}
