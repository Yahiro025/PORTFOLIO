import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { RibbonWeek } from '@/lib/ribbon'
import type { GitHubSnapshot, OpenSourceSnapshot } from '@/types'

import {
    useEffect,
    useMemo,
    useRef,
    useState
} from 'react'
import { ArrowUpRight } from 'lucide-react'

import { ActivityRibbon } from '@/components/landing/activity-ribbon'
import { addLoop } from '@/lib/frame'
import { clamp01, isLowPowerDevice, prefersReducedMotion, smoothstep } from '@/lib/motion'
import {
    activityStats,
    countPerWeek,
    weekLabel,
    weeklyContributions
} from '@/lib/ribbon'
import { CONTACT } from '@/constants/client'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Fixed English UTC formatting: Intl output can differ between server and browser ICU builds.
const shortDate = (iso: string) => {
    const date = new Date(iso)
    return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

const SWEEP_MS = 1900

interface ActivityProps {
    github: GitHubSnapshot
    openSource: OpenSourceSnapshot
}

interface WeeklyRibbonProps {
    weeks: RibbonWeek[]
    merged: number[]
    stats: { label: string; value: string; note?: string }[]
}

const dayCount = (days: number) => `${days} day${days === 1 ? '' : 's'}`

// The chart plays from the first week to the latest each time it scrolls up into view, until someone takes over.
const WeeklyRibbon: FC<WeeklyRibbonProps> = ({ weeks, merged, stats }): ReactNode => {
    const last = weeks.length - 1
    const [index, setIndex] = useState(last)
    const rootRef = useRef<HTMLDivElement>(null)
    const cancelSweep = useRef<() => void>(() => {})
    const points = useMemo(() => weeks.map((week, i) => ({
        label: weekLabel(week),
        value: week.value,
        total: week.total,
        merged: merged[i],
        partial: i === last && week.days < 7
    })), [weeks, merged, last])

    useEffect(() => {
        const root = rootRef.current
        if (!root || prefersReducedMotion() || isLowPowerDevice() || typeof IntersectionObserver === 'undefined') return
        let stop: (() => void) | null = null
        let startedAt = 0
        const halt = () => {
            stop?.()
            stop = null
        }
        cancelSweep.current = halt
        const job: FrameJob = {
            write: () => {
                const t = clamp01((performance.now() - startedAt) / SWEEP_MS)
                setIndex(Math.round(last * smoothstep(t)))
                if (t >= 1) halt()
            }
        }
        // content-visibility can swallow the first off-screen report, so arm straight away when below the fold.
        const section = root.closest('section')
        let armed = section !== null && section.getBoundingClientRect().top > window.innerHeight
        if (armed) setIndex(0)

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting && entry.boundingClientRect.top > 0) {
                halt()
                armed = true
                setIndex(0)
            } else if (armed && entry.intersectionRatio >= 0.5) {
                armed = false
                startedAt = performance.now()
                stop = addLoop(job)
            }
        }, { threshold: [0, 0.5] })
        observer.observe(root)

        return () => {
            observer.disconnect()
            halt()
        }
    }, [last])

    return (
        <div ref={rootRef} className='mt-14'>
            <ActivityRibbon
                label='Contributions per week'
                unit='contributions'
                data={points}
                index={index}
                onIndexChange={next => {
                    cancelSweep.current()
                    setIndex(next)
                }}
            >
                <dl className='activity-ribbon__stats'>
                    {stats.map(stat => (
                        <div key={stat.label}>
                            <dt>{stat.label}</dt>
                            <dd>{stat.value}{stat.note && <small> {stat.note}</small>}</dd>
                        </div>
                    ))}
                </dl>
            </ActivityRibbon>
        </div>
    )
}

export const Activity: FC<ActivityProps> = ({ github, openSource }): ReactNode => {
    const { weeks, merged, stats } = useMemo(() => {
        const weeks = weeklyContributions(github.contributions)
        const { currentStreak, longestStreak, activeDays } = activityStats(github.contributions)

        return {
            weeks,
            merged: countPerWeek(weeks, openSource.contributions.flatMap(repo => repo.prs.map(pr => pr.mergedAt))),
            // A streak that has just reset says nothing worth a slot.
            stats: [
                ...(currentStreak > 1 ? [{ label: 'Current streak', value: dayCount(currentStreak) }] : []),
                { label: 'Longest streak', value: dayCount(longestStreak) },
                { label: 'Active days', value: String(activeDays) },
                { label: 'Open-source merges', value: String(openSource.prCount), note: `across ${openSource.repoCount} project${openSource.repoCount === 1 ? '' : 's'}` }
            ]
        }
    }, [github.contributions, openSource])

    return (
        <section id='activity' data-tone='bone' className='tone-bone px-5 pb-28 pt-24 sm:px-10 md:pb-36 md:pt-28'>
            <div className='grid gap-8 md:grid-cols-12 md:items-end'>
                <div className='md:col-span-6'>
                    <p className='mb-5 flex items-center gap-[0.32em] text-heading font-bold tracking-[-0.03em] md:mb-7'>
                        <svg viewBox='0 0 24 24' fill='currentColor' aria-hidden className='size-[1.05em] shrink-0'>
                            <path d='M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' />
                        </svg>
                        GitHub
                    </p>
                    <h2 className='display text-display font-bold'>
                        In the commit log<span aria-hidden className='ml-[0.06em] inline-block size-[0.3em] rounded-full bg-ember' />
                    </h2>
                </div>
                <div className='flex flex-col items-start gap-5 md:col-span-5 md:col-start-8'>
                    <p className='text-lead leading-relaxed text-muted-bone'>
                        <span className='font-semibold text-ink tabular'>{github.publicRepos}</span> public repositories on GitHub, and a year of commits.
                    </p>
                    <div className='flex flex-wrap items-center gap-x-5 gap-y-2'>
                        <a
                            href={CONTACT.github}
                            target='_blank'
                            rel='noreferrer'
                            className='inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-3 font-semibold text-bone transition-colors hover:bg-ink-2'
                        >
                            @{github.login} on GitHub
                            <ArrowUpRight className='size-4' aria-hidden />
                        </a>
                        <span className='text-small text-muted-bone'>Snapshot refreshed {shortDate(github.fetchedAt)}</span>
                    </div>
                </div>
            </div>

            {weeks.length > 1 && <WeeklyRibbon weeks={weeks} merged={merged} stats={stats} />}

            <ul className='mt-16 grid border-t border-bone-line md:grid-cols-2 md:gap-x-10'>
                {github.repos.map(repo => (
                    <li key={repo.name} className='border-b border-bone-line'>
                        <a
                            href={repo.url}
                            target='_blank'
                            rel='noreferrer'
                            className='group grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 py-5'
                        >
                            <span className='text-title font-semibold tracking-[-0.02em] underline-offset-4 group-hover:underline'>{repo.name}</span>
                            <span className='font-mono text-data text-muted-bone tabular'>
                                {repo.language ?? 'Repository'} · {shortDate(repo.pushedAt)}
                            </span>
                            {repo.description && (
                                <span className='col-span-2 text-body text-muted-bone'>{repo.description}</span>
                            )}
                        </a>
                    </li>
                ))}
            </ul>
        </section>
    )
}
