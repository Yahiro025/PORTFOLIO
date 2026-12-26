import type { GitHubContributionCalendar } from '@/types'

// Weekly totals for the activity ribbon.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_MS = 86_400_000
// A quiet stretch this long means the story starts after it.
const GAP_WEEKS = 8

export interface RibbonWeek {
    // Inclusive UTC timestamps of the days the calendar actually covers.
    start: number
    end: number
    days: number
    value: number
    // Everything up to and including this week, counting weeks the ribbon leaves out.
    total: number
}

// Sunday to Saturday totals, starting after the last long empty stretch. The final week may be partial.
export const weeklyContributions = ({ startDate, startWeekday, days }: GitHubContributionCalendar): RibbonWeek[] => {
    const origin = Date.parse(`${startDate}T00:00:00Z`)
    if (!Number.isFinite(origin)) return []
    const weeks: RibbonWeek[] = []
    days.forEach(([count], index) => {
        const column = Math.floor((startWeekday + index) / 7)
        const at = origin + index * DAY_MS
        const week = weeks[column] ??= { start: at, end: at, days: 0, value: 0, total: 0 }
        week.end = at
        week.days += 1
        week.value += count
    })

    let from = 0
    let empty = 0
    let total = 0
    weeks.forEach((week, index) => {
        total += week.value
        week.total = total
        if (week.value > 0) {
            if (empty >= GAP_WEEKS) from = index
            empty = 0
        } else {
            empty += 1
        }
    })

    return weeks.slice(from)
}

export const weekLabel = ({ start, end }: RibbonWeek): string => {
    const a = new Date(start)
    const b = new Date(end)
    const last = `${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`
    if (start === end) return last

    return a.getUTCMonth() === b.getUTCMonth()
        ? `${a.getUTCDate()}–${last}`
        : `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} – ${last}`
}

// How many of the given YYYY-MM-DD dates fall inside each week.
export const countPerWeek = (weeks: RibbonWeek[], dates: string[]): number[] => {
    const counts = weeks.map(() => 0)
    for (const date of dates) {
        const at = Date.parse(`${date.slice(0, 10)}T00:00:00Z`)
        const index = weeks.findIndex(week => at >= week.start && at <= week.end)
        if (index >= 0) counts[index] += 1
    }

    return counts
}

export interface ActivityStats {
    currentStreak: number
    longestStreak: number
    activeDays: number
}

// A quiet final day does not end the current streak: it may simply not be over yet.
export const activityStats = ({ days }: GitHubContributionCalendar): ActivityStats => {
    let run = 0
    let previousRun = 0
    let longestStreak = 0
    let activeDays = 0
    for (const [count] of days) {
        previousRun = run
        run = count > 0 ? run + 1 : 0
        if (count > 0) activeDays += 1
        longestStreak = Math.max(longestStreak, run)
    }

    return { currentStreak: run || previousRun, longestStreak, activeDays }
}
