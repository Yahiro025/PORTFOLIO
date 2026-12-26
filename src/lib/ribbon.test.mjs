import assert from 'node:assert/strict'
import test from 'node:test'

import { activityStats, countPerWeek, weekLabel, weeklyContributions } from './ribbon.ts'

const calendar = (startDate, counts) => ({
    startDate,
    startWeekday: new Date(`${startDate}T00:00:00Z`).getUTCDay(),
    days: counts.map(count => [count, count ? 1 : 0])
})

test('weekly totals respect partial first and last weeks and lose nothing', () => {
    // 2026-12-02 is a Wednesday.
    const weeks = weeklyContributions(calendar('2026-12-02', Array(12).fill(2)))
    assert.deepEqual(weeks.map(week => [week.days, week.value]), [[4, 8], [7, 14], [1, 2]])
    assert.equal(weekLabel(weeks[1]), '6–12 Dec')
    assert.equal(weekLabel(weeks[2]), '13 Dec')
})

test('the ribbon starts after the last long quiet stretch only', () => {
    const quiet = weeklyContributions(calendar('2026-01-04', [5, ...Array(69).fill(0), 3, ...Array(6).fill(0), 4]))
    assert.deepEqual(quiet.map(week => week.value), [3, 4])
    // The running total still counts the 5 before the quiet stretch.
    assert.deepEqual(quiet.map(week => week.total), [8, 12])
    const short = weeklyContributions(calendar('2026-01-04', [5, ...Array(20).fill(0), 3]))
    assert.deepEqual(short.map(week => week.value), [5, 0, 0, 3])
    assert.deepEqual(weeklyContributions(calendar('2026-01-04', [])), [])
})

test('week labels name both months when a week crosses them', () => {
    const weeks = weeklyContributions(calendar('2026-05-24', Array(14).fill(1)))
    assert.equal(weekLabel(weeks[0]), '24–30 May')
    assert.equal(weekLabel(weeks[1]), '31 May – 6 Jun')
})

test('dates are counted in the week that contains them, edges included', () => {
    const weeks = weeklyContributions(calendar('2026-12-06', Array(14).fill(1)))
    assert.deepEqual(countPerWeek(weeks, ['2026-12-05', '2026-12-06', '2026-12-12', '2026-12-13', '2026-12-20', 'nope']), [2, 1])
    assert.deepEqual(countPerWeek([], ['2026-12-06']), [])
})

test('streaks survive an unfinished final day but not a missed one', () => {
    const stats = counts => activityStats(calendar('2026-12-01', counts))
    assert.deepEqual(stats([1, 1, 1, 0, 2, 2]), { currentStreak: 2, longestStreak: 3, activeDays: 5 })
    assert.equal(stats([1, 1, 0]).currentStreak, 2)
    assert.equal(stats([1, 1, 0, 0]).currentStreak, 0)
    assert.deepEqual(stats([]), { currentStreak: 0, longestStreak: 0, activeDays: 0 })
})
