import type { FC, ReactNode } from 'react'
import type { OpenSourceContribution } from '@/types'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Search, X } from 'lucide-react'

import { cn, formatStars } from '@/lib/utils'
import { prefersReducedMotion } from '@/lib/motion'
import { FEATURED_PULL_REQUESTS } from '@/constants/client'
import { REPO_MARKS } from '@/components/landing/repo-marks'

interface PullRequestSheetProps {
    open: boolean
    onClose: () => void
    contributions: OpenSourceContribution[]
    prCount: number
    stars: string
    period: string
    focusRepoId?: string | null
    onClearFocusRepo?: () => void
}

type SheetFilter = 'all' | 'multi' | 'featured'

const FEATURED_SET = new Set(FEATURED_PULL_REQUESTS.map(item => `${item.id}#${item.number}`))

const formatDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export const PullRequestSheet: FC<PullRequestSheetProps> = ({
    open,
    onClose,
    contributions,
    prCount,
    stars,
    period,
    focusRepoId = null,
    onClearFocusRepo
}): ReactNode => {
    const [mounted, setMounted] = useState(open)
    const [query, setQuery] = useState('')
    const [filter, setFilter] = useState<SheetFilter>('all')
    const dialogRef = useRef<HTMLDialogElement>(null)
    const listRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (open) {
            setMounted(true)
            setFilter('all')
            setQuery('')

            return
        }
        if (!mounted) return
        const dialog = dialogRef.current
        if (dialog?.open) dialog.close()
        const delay = prefersReducedMotion() ? 0 : 230
        const timer = window.setTimeout(() => setMounted(false), delay)

        return () => window.clearTimeout(timer)
    }, [open, mounted])

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog || !open) return
        if (!dialog.open) dialog.showModal()

        const hold = (event: Event) => {
            if (!listRef.current?.contains(event.target as Node)) event.preventDefault()
        }
        const onKey = (event: KeyboardEvent) => {
            if (event.key === '/' && document.activeElement !== inputRef.current) {
                event.preventDefault()
                inputRef.current?.focus()
            }
        }
        dialog.addEventListener('wheel', hold, { passive: false })
        dialog.addEventListener('touchmove', hold, { passive: false })
        dialog.addEventListener('keydown', onKey)

        return () => {
            dialog.removeEventListener('wheel', hold)
            dialog.removeEventListener('touchmove', hold)
            dialog.removeEventListener('keydown', onKey)
        }
    }, [open, mounted])

    // Scroll spotlighted repository into view when opened by clicking an orbiting planet.
    useEffect(() => {
        if (!open || !focusRepoId) return
        const frame = window.requestAnimationFrame(() => {
            const target = listRef.current?.querySelector<HTMLElement>(`[data-sheet-repo="${focusRepoId}"]`)
            target?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
        })

        return () => window.cancelAnimationFrame(frame)
    }, [open, focusRepoId])

    const multiMergeCount = useMemo(
        () => contributions.filter(repo => repo.prs.length > 1).reduce((sum, repo) => sum + repo.prs.length, 0),
        [contributions]
    )

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()

        return contributions.flatMap(repo => {
            if (filter === 'multi' && repo.prs.length < 2) return []

            const repoMatches = needle.length > 0 && (
                repo.project.toLowerCase().includes(needle)
                || repo.repo.toLowerCase().includes(needle)
                || repo.area.toLowerCase().includes(needle)
            )

            const prs = repo.prs.filter(pr => {
                if (filter === 'featured' && !pr.points && !FEATURED_SET.has(`${repo.id}#${pr.number}`)) return false
                if (!needle || repoMatches) return true

                return pr.title.toLowerCase().includes(needle)
                    || `#${pr.number}`.includes(needle)
                    || String(pr.number).includes(needle)
                    || (pr.points?.some(point => point.toLowerCase().includes(needle)) ?? false)
            })

            return prs.length > 0 ? [{ ...repo, prs }] : []
        })
    }, [contributions, filter, query])

    const shownPrCount = useMemo(
        () => filtered.reduce((sum, repo) => sum + repo.prs.length, 0),
        [filtered]
    )

    const focusedRepo = useMemo(
        () => focusRepoId ? contributions.find(repo => repo.id === focusRepoId) ?? null : null,
        [contributions, focusRepoId]
    )

    // Lazily mounted on demand so 50+ KB of archive markup stays out of initial HTML and DOM.
    if (!open && !mounted) return null

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby='pr-sheet-title'
            onClose={onClose}
            onClick={event => {
                if (event.target === event.currentTarget) event.currentTarget.close()
            }}
            className='pr-sheet'
        >
            <div className='pr-sheet-panel tone-bone flex flex-col border-l border-ink/15'>
                <div className='border-b border-ink/15 px-5 pb-4 pt-5 sm:px-8 sm:pt-6'>
                    <div className='flex items-start justify-between gap-4'>
                        <div>
                            <h3 id='pr-sheet-title' className='text-title font-bold tracking-[-0.02em]'>
                                {prCount} pull requests
                            </h3>
                            <p className='mt-1 font-mono text-micro tabular text-muted-bone'>
                                {contributions.length} repositories · {stars} combined stars · {period}
                            </p>
                        </div>
                        <button
                            type='button'
                            aria-label='Close'
                            onClick={() => dialogRef.current?.close()}
                            className='grid size-10 shrink-0 place-items-center rounded-full bg-ink text-bone transition-transform duration-150 ease-out hover:-translate-y-px active:scale-[0.97]'
                        >
                            <X className='size-5' aria-hidden />
                        </button>
                    </div>

                    <div className='mt-4 flex items-center gap-2.5 rounded-full border border-ink/20 bg-bone px-3.5 py-2 focus-within:border-ink'>
                        <Search className='size-4 shrink-0 text-muted-bone' aria-hidden />
                        <input
                            ref={inputRef}
                            type='text'
                            inputMode='search'
                            autoComplete='off'
                            spellCheck={false}
                            value={query}
                            onChange={event => {
                                setQuery(event.target.value)
                                if (focusRepoId) onClearFocusRepo?.()
                            }}
                            placeholder='Filter by repository, PR title, area, or #number…'
                            aria-label='Filter merged pull requests'
                            className='min-w-0 flex-1 bg-transparent text-small text-ink placeholder:text-muted-bone focus:outline-none'
                        />
                        {query ? (
                            <button
                                type='button'
                                onClick={() => setQuery('')}
                                className='rounded-full bg-ink/10 px-2.5 py-0.5 font-mono text-micro text-ink transition-colors hover:bg-ink hover:text-bone'
                            >
                                Clear
                            </button>
                        ) : (
                            <kbd aria-hidden className='hidden rounded-full border border-ink/20 px-2 py-0.5 font-mono text-micro text-muted-bone sm:inline-block'>
                                /
                            </kbd>
                        )}
                    </div>

                    <div className='mt-3 flex flex-wrap items-center justify-between gap-2'>
                        <div className='flex flex-wrap items-center gap-1.5' role='group' aria-label='Filter pull request archive'>
                            {([
                                { id: 'all', label: `All (${prCount})` },
                                { id: 'multi', label: `Repeat repos (${multiMergeCount})` },
                                { id: 'featured', label: 'Key merges' }
                            ] as const).map(tab => (
                                <button
                                    key={tab.id}
                                    type='button'
                                    aria-pressed={filter === tab.id}
                                    onClick={() => {
                                        setFilter(tab.id)
                                        if (focusRepoId) onClearFocusRepo?.()
                                    }}
                                    className={cn(
                                        'rounded-full px-3 py-1 text-micro font-semibold transition-colors duration-150',
                                        filter === tab.id
                                            ? 'bg-ink text-bone'
                                            : 'border border-ink/20 text-ink hover:bg-ink/10'
                                    )}
                                >
                                    {tab.label}
                                </button>
                            ))}

                            {focusedRepo && (
                                <button
                                    type='button'
                                    onClick={() => onClearFocusRepo?.()}
                                    className='inline-flex items-center gap-1.5 rounded-full bg-ember px-3 py-1 text-micro font-semibold text-ink'
                                >
                                    <span>{focusedRepo.project}</span>
                                    <X className='size-3' aria-hidden />
                                </button>
                            )}
                        </div>

                        <span className='font-mono text-micro tabular text-muted-bone'>
                            {shownPrCount} shown
                        </span>
                    </div>
                </div>

                <div
                    ref={listRef}
                    tabIndex={0}
                    role='region'
                    aria-label='All merged pull requests'
                    className='pr-sheet-list min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 sm:px-8'
                >
                    {filtered.length === 0 ? (
                        <div className='py-14 text-center'>
                            <p className='text-body font-semibold text-ink'>
                                No merged pull requests match &ldquo;{query.trim()}&rdquo;.
                            </p>
                            <p className='mt-1 text-small text-muted-bone'>
                                Try another repository name, domain keyword, or pull request number.
                            </p>
                            <button
                                type='button'
                                onClick={() => {
                                    setQuery('')
                                    setFilter('all')
                                    onClearFocusRepo?.()
                                }}
                                className='mt-4 rounded-full bg-ink px-5 py-2 text-small font-semibold text-bone transition-transform duration-150 hover:-translate-y-px active:scale-[0.97]'
                            >
                                Reset filters
                            </button>
                        </div>
                    ) : (
                        <ul>
                            {filtered.map(repo => {
                                const Icon = REPO_MARKS.get(repo.id)
                                const isSpotlight = repo.id === focusRepoId

                                return (
                                    <li
                                        key={repo.id}
                                        data-sheet-repo={repo.id}
                                        className={cn(
                                            'pr-sheet-repo border-b border-ink/20 py-4 transition-colors duration-300',
                                            isSpotlight && 'is-spotlight -mx-3 rounded-[14px] border-b-transparent bg-ink/[0.055] px-3 my-1.5'
                                        )}
                                    >
                                        <div className='flex items-center justify-between gap-3'>
                                            <div className='flex min-w-0 items-center gap-2.5'>
                                                <span
                                                    aria-hidden
                                                    className={cn(
                                                        'grid size-7 shrink-0 place-items-center rounded-full text-micro font-bold transition-colors duration-300',
                                                        isSpotlight ? 'bg-ember text-ink' : 'bg-ink text-bone'
                                                    )}
                                                >
                                                    {Icon ? <Icon className='size-3.5' /> : repo.project.charAt(0).toUpperCase()}
                                                </span>
                                                <div className='min-w-0'>
                                                    <div className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'>
                                                        <h4 className='text-lead font-bold leading-snug tracking-[-0.01em]'>{repo.project}</h4>
                                                        <span className='truncate text-micro text-muted-bone'>{repo.area}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className='flex shrink-0 items-center gap-2'>
                                                {repo.prs.length > 1 && (
                                                    <span className='rounded-full border border-ink/20 px-2 py-0.5 font-mono text-micro tabular text-ink'>
                                                        {repo.prs.length} PRs
                                                    </span>
                                                )}
                                                <span className='font-mono text-data tabular text-muted-bone'>
                                                    {formatStars(repo.stars)} stars
                                                </span>
                                            </div>
                                        </div>

                                        <ul className='mt-2 flex flex-col pl-9'>
                                            {repo.prs.map(pr => (
                                                <li key={pr.number} className='border-t border-ink/10 first:border-t-0'>
                                                    <a
                                                        href={pr.url}
                                                        target='_blank'
                                                        rel='noreferrer'
                                                        className='group flex items-baseline justify-between gap-4 py-2 text-small'
                                                    >
                                                        <span className='inline-flex items-baseline gap-1.5 font-medium underline decoration-transparent underline-offset-4 transition-colors duration-150 group-hover:decoration-current'>
                                                            <span>{pr.title}</span>
                                                            <ArrowUpRight
                                                                aria-hidden
                                                                className='size-3.5 shrink-0 translate-y-0.5 opacity-40 transition-all duration-150 group-hover:translate-x-0.5 group-hover:translate-y-0 group-hover:opacity-100'
                                                            />
                                                        </span>
                                                        <span className='shrink-0 font-mono text-data tabular text-muted-bone'>
                                                            #{pr.number} · {formatDate(pr.mergedAt)}
                                                        </span>
                                                    </a>
                                                    {pr.points && (
                                                        <ul className='mb-2 flex flex-col gap-1 border-l-2 border-ember pl-3 text-small text-muted-bone'>
                                                            {pr.points.map(point => <li key={point}>{point}</li>)}
                                                        </ul>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </dialog>
    )
}
