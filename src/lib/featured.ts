import type { FeaturedPullRequest, OpenSourceContribution, OpenSourcePullRequest } from '@/types'

export interface FeaturedRow {
    repo: OpenSourceContribution
    pr: OpenSourcePullRequest
}

// Chosen pull requests in their given order. A choice GitHub no longer returns is replaced by the
// latest merge of the next most-starred repository, so the list keeps its length.
export const pickFeatured = (contributions: OpenSourceContribution[], choices: FeaturedPullRequest[]): FeaturedRow[] => {
    const rows = choices.flatMap(choice => {
        const repo = contributions.find(item => item.id === choice.id)
        const pr = repo?.prs.find(item => item.number === choice.number)

        return repo && pr ? [{ repo, pr }] : []
    })
    const used = new Set(rows.map(row => row.repo.id))
    const spares = contributions.filter(repo => !used.has(repo.id) && repo.prs.length > 0)

    return [...rows, ...spares.slice(0, choices.length - rows.length).map(repo => ({ repo, pr: repo.prs[0] }))]
}
