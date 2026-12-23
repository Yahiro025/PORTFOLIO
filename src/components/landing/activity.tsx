import type { FC, ReactNode } from 'react'
import type { GitHubSnapshot } from '@/types'

import { useEffect, useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'

import { CONTACT } from '@/constants/folio'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Fixed English UTC formatting: Intl output can differ between server and browser ICU builds.
const shortDate = (iso: string) => {
    const date = new Date(iso)
    return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

const DOT_TONE = [
    'stroke-ink/15',
    'stroke-ember/30',
    'stroke-ember/55',
    'stroke-ember/80',
    'stroke-ember'
]

const CELL = 10
const GAP = 3
const CALENDAR_HEIGHT = 7 * (CELL + GAP) - GAP
const LABEL_PAD_LEFT = 30
const LABEL_PAD_TOP = 18
const WEEKDAY_HINTS = [
    { label: 'Mon', row: 1 },
    { label: 'Wed', row: 3 },
    { label: 'Fri', row: 5 }
]
const LEGEND_TONE = ['bg-ink/15', 'bg-ember/30', 'bg-ember/55', 'bg-ember/80', 'bg-ember']

export const Activity: FC<{ github: GitHubSnapshot }> = ({ github }): ReactNode => {
    const scrollerRef = useRef<HTMLDivElement>(null)
    const { startDate, startWeekday, days } = github.contributions

    // Recent weeks first on narrow screens.
    useEffect(() => {
        const node = scrollerRef.current
        if (node) node.scrollLeft = node.scrollWidth
    }, [])

    // The first week is partial: it ends on Saturday, then every column is a full Sunday-Saturday week.
    const firstWeekLength = 7 - startWeekday
    const weekCount = days.length === 0
        ? 0
        : 1 + Math.ceil(Math.max(0, days.length - firstWeekLength) / 7)
    const calendarWidth = weekCount * (CELL + GAP) - GAP
    const levelPaths: string[][] = DOT_TONE.map(() => [])
    const monthLabels: { column: number; month: number }[] = []
    const date = new Date(`${startDate}T00:00:00Z`)
    days.forEach(([, level], index) => {
        const column = index < firstWeekLength ? 0 : 1 + Math.floor((index - firstWeekLength) / 7)
        const x = column * (CELL + GAP) + CELL / 2
        const y = ((startWeekday + index) % 7) * (CELL + GAP) + CELL / 2
        levelPaths[level]?.push(`M${x},${y}h0`)

        if (index === 0 || date.getUTCDate() === 1) {
            const previous = monthLabels[monthLabels.length - 1]
            if (previous && column - previous.column < 2) monthLabels.pop()
            monthLabels.push({ column, month: date.getUTCMonth() })
        }
        date.setUTCDate(date.getUTCDate() + 1)
    })
    const chartWidth = LABEL_PAD_LEFT + calendarWidth + GAP
    const chartHeight = LABEL_PAD_TOP + CALENDAR_HEIGHT

    return (
        <section id='activity' data-tone='bone' className='tone-bone px-5 py-28 sm:px-10 md:py-36'>
            <div className='grid gap-8 md:grid-cols-12 md:items-end'>
                <h2 className='display text-display font-bold md:col-span-6'>
                    In the commit log<span aria-hidden className='ml-[0.06em] inline-block size-[0.3em] rounded-full bg-ember' />
                </h2>
                <div className='flex flex-col items-start gap-5 md:col-span-5 md:col-start-8'>
                    <p className='text-lead leading-relaxed text-muted-bone'>
                        <span className='font-semibold text-ink tabular'>{github.totalContributions.toLocaleString('en-US')}</span> contributions in the last year across{' '}
                        <span className='font-semibold text-ink tabular'>{github.publicRepos}</span> public repositories on GitHub.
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

            {days.length > 0 && (
                <>
                    <div ref={scrollerRef} role='region' aria-label='Contribution calendar' tabIndex={0} data-lenis-prevent className='no-scrollbar mt-14 overflow-x-auto'>
                        <svg
                            role='img'
                            aria-label={`Contribution calendar: ${github.totalContributions} contributions in the last year`}
                            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                            width={chartWidth}
                            height={chartHeight}
                            fill='none'
                            strokeWidth={CELL}
                            strokeLinecap='square'
                            className='block h-auto w-full min-w-[52rem] text-muted-bone'
                        >
                            <g fill='currentColor' fontSize={9}>
                                {monthLabels.map(({ column, month }) => (
                                    <text key={`${column}-${month}`} x={LABEL_PAD_LEFT + column * (CELL + GAP) + (column === weekCount - 1 ? CELL : 0)} y={12} textAnchor={column === weekCount - 1 ? 'end' : 'start'}>{MONTHS[month]}</text>
                                ))}
                                {WEEKDAY_HINTS.map(({ label, row }) => (
                                    <text key={label} x={LABEL_PAD_LEFT - 6} y={LABEL_PAD_TOP + row * (CELL + GAP) + CELL / 2} textAnchor='end' dominantBaseline='central'>{label}</text>
                                ))}
                            </g>
                            <g transform={`translate(${LABEL_PAD_LEFT} ${LABEL_PAD_TOP})`}>
                                {DOT_TONE.map((tone, level) => (
                                    <path key={tone} className={tone} d={levelPaths[level]?.join('')} />
                                ))}
                            </g>
                        </svg>
                    </div>
                    <div className='mt-3 flex items-center justify-end gap-1.5 text-micro text-muted-bone'>
                        <span>Less</span>
                        {LEGEND_TONE.map(tone => (
                            <span key={tone} aria-hidden className={`size-2.5 rounded-[2px] ${tone}`} />
                        ))}
                        <span>More</span>
                    </div>
                </>
            )}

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
