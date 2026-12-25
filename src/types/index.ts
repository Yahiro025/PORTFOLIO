import type { ReactNode } from 'react'

export interface LayoutProps {
    children: ReactNode
}

export interface LogoProps {
    width?: number
    height?: number
    className?: string
}

export interface SeoProps {
    title?: string
    description?: string
    ogImage?: string
}

export interface SiteConfig {
    name: string
    description: string
    url: string
}

export interface FolioLayout {
    titleAreaVh: number
    titleTopVh: number
    titleMidVh: number
    titleSlotVh: number
    titleVisible: number
    titleFontVhMax: number
    titleFontVhMin: number
    imageWrapperTopVh: number
    imageWrapperHeightVh: number
    imageWrapperMidViewportVh: number
    imageHeightVh: number
    imageGapVh: number
    imagePitchVh: number
    imageOffsetPx: number
    pixelsPerItem: number
}

interface PortfolioItemBase {
    id: string
    title: string
    descriptor?: string
    year: string
    meta: string
    summary: string
}

export interface ProjectAward {
    placement: string
    organizer: string
    event: string
}

export interface ProjectItem extends PortfolioItemBase {
    kind: 'project'
    sourceUrl?: string
    liveUrl?: string
    embed?: boolean
    posterUrl?: string
    stack: string[]
    highlights: string[]
    role?: string
    awards?: ProjectAward[]
}

export interface OpenSourcePullRequest {
    number: number
    title: string
    url: string
    mergedAt: string
    points?: string[]
}

export interface OpenSourceContribution {
    id: string
    project: string
    repo: string
    stars: number
    area: string
    prs: OpenSourcePullRequest[]
}

// A pull request picked for the short list, by contribution id and number.
export interface FeaturedPullRequest {
    id: string
    number: number
}

// Merged upstream work as rendered: live GitHub data plus display-ready totals.
export interface OpenSourceSnapshot {
    contributions: OpenSourceContribution[]
    prCount: number
    repoCount: number
    stars: string
    period: string
}

export interface OpenSourceProps {
    openSource: OpenSourceSnapshot
}

// One frame in the project orbit: a real screenshot tied to a project or merged PR.
export interface OrbitCard {
    id: string
    src: string
    thumbSrc: string
    width: number
    height: number
    ref: string
    prNumber?: number
    label: string
}

export interface AboutItem extends PortfolioItemBase {
    kind: 'about'
    avatarUrl: string
    focus: string[]
    tagline: string
    currently: string[]
}

export interface ResumeItem extends PortfolioItemBase {
    kind: 'resume'
    school: string
    program: string
    status: string
    highSchools: { name: string; level: string }[]
    focus: string[]
    sourceUrl: string
    pdfUrl: string
}

export interface GitHubItem extends PortfolioItemBase {
    kind: 'github'
    login: string
    profileUrl: string
}

export type PortfolioItem = ProjectItem | AboutItem | ResumeItem | GitHubItem

export interface GitHubRepoSummary {
    name: string
    url: string
    language: string | null
    description: string | null
    pushedAt: string
}

// [count, level] keeps page props small; the level maps to a rendered dot tone.
export type GitHubContributionDay = [count: number, level: number]

// startDate + startWeekday reconstruct every date and UTC weekday without repeating an ISO string per day.
export interface GitHubContributionCalendar {
    startDate: string
    startWeekday: number
    days: GitHubContributionDay[]
}

export interface GitHubSnapshot {
    login: string
    publicRepos: number
    totalContributions: number
    contributions: GitHubContributionCalendar
    repos: GitHubRepoSummary[]
    fetchedAt: string
}

export interface HomeProps {
    github: GitHubSnapshot | null
    openSource: OpenSourceSnapshot
}
