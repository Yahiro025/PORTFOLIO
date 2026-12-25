import type { ReactNode } from 'react'
import type { ProjectAward } from '@/types'

import { cn } from '@/lib/utils'

const Laurel = (): ReactNode => (
    <svg
        aria-hidden
        viewBox='0 0 24 60'
        fill='currentColor'
        className='h-7 w-auto text-ember last-of-type:-scale-x-100 @xs:h-9 @md:row-span-2 @md:h-16 @lg:h-18'
    >
        <path d='
            M10 11Q12 2 22 0Q19 9 10 11Z
            M7.5 19C4 14 5 7 8 4C10 9 11 13 7.5 19Z
            M9 20C10 14 15 11 21 10.5C18 16 14 19.5 9 20Z
            M6 29C1.5 26 .5 21 1.5 14.5C6 17.5 8 23 6 29Z
            M8 30.5C8.5 24.5 12.5 21 18.5 19C17 24 13.5 28.5 8 30.5Z
            M8 39.5C2 37.5 0 33 0 26.5C4 28 7.5 33 8 39.5Z
            M10 40.5C8 35 11 29.5 16 27C16 33 14 37.5 10 40.5Z
            M13.5 50C7 49 3 45 1 38.5C6.5 40 10.5 44 13.5 50Z
            M15 50.5C11 45 13 39.5 16.5 35.5C18 41 18 45 15 50.5Z
            M24 60C17 59.5 12 58 7 51.5C14 52 18.5 54.5 24 60Z
            M24 57C19 54 17.5 49 19.5 43C23.5 47 25 50.5 24 57Z
        ' />
    </svg>
)

export const ProjectAwards = ({ awards }: { awards: ProjectAward[] }): ReactNode => (
    <ul aria-label='Awards' className='@container flex flex-wrap gap-y-4'>
        {awards.map(({ placement, organizer, event }) => (
            <li
                key={`${organizer}-${event}`}
                className={cn(
                    'relative grid grow basis-32 grid-cols-[auto_auto_auto] items-center justify-center gap-1 text-center',
                    'before:absolute before:inset-y-1/4 before:left-0 before:border-ink-line @3xs:not-first:before:border-l',
                    '@xs:gap-x-1.5 @md:gap-x-2 @lg:gap-x-3'
                )}
            >
                <Laurel />
                <strong className='text-small font-semibold leading-tight tracking-tight @xs:text-body @md:text-lead @lg:text-title'>
                    {placement}
                </strong>
                <Laurel />
                <span className='col-span-3 text-data leading-tight text-muted-ink @md:col-span-1 @md:col-start-2 @md:row-start-2 @lg:text-small'>
                    {organizer}<br />{event}
                </span>
            </li>
        ))}
    </ul>
)
