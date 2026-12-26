/*
 * Activity Ribbon from React Bits (https://reactbits.dev/micro/activity-ribbon), adapted for this site:
 * CSS lives in globals.css, it fills its container, follows the page accent, skips the change badge for an
 * unfinished period, shows a running total, and keeps a scrub from counting as a page click.
 *
 * MIT + Commons Clause License Condition v1.0. Copyright (c) 2026 David Haz
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, and distribute the Software as part of an application, website,
 * or product, subject to the following conditions: the above copyright notice and this permission notice shall be
 * included in all copies or substantial portions of the Software. You may not sell, sublicense, or redistribute the
 * components themselves, whether alone, in a bundle, or as a ported version. THE SOFTWARE IS PROVIDED "AS IS",
 * WITHOUT WARRANTY OF ANY KIND. Full text: https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md
 */
import type { CSSProperties, PointerEvent, ReactNode } from 'react'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { isLowPowerDevice, prefersReducedMotion } from '@/lib/motion'

// A partial point is still being counted, so comparing it with a full one would mislead.
export type ActivityPoint = { label: string; value: number; total: number; merged: number; partial?: boolean }
interface ActivityRibbonProps {
    data: ActivityPoint[]
    label: string
    unit: string
    index: number
    onIndexChange: (index: number) => void
    children?: ReactNode
}
const STROKE = 2.5
const TOTAL_STROKE = 1.75
const format = new Intl.NumberFormat('en-US')
const clamp = (i: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(i)))
function Readout({ text, index }: { text: string; index: number }) {
    const [roll, setRoll] = useState({
        from: { text, index },
        to: { text, index },
        direction: 1,
        position: 0,
        velocity: 0
    })
    const target = useRef({ text, index })
    const start = useRef(() => {})

    useLayoutEffect(() => {
        const still = prefersReducedMotion() || isLowPowerDevice()
        const wheel = { from: target.current, to: target.current, direction: 1, position: 0, velocity: 0 }
        let frame = 0
        let last = 0
        function settle() {
            cancelAnimationFrame(frame)
            frame = 0
            wheel.from = wheel.to = target.current
            wheel.position = wheel.velocity = 0
            setRoll({ ...wheel })
        }
        function tick(now: number) {
            const goal = target.current
            const reverse = (goal.index - wheel.from.index) * wheel.direction < 0
            const dest = goal.text === wheel.from.text ? 0 : goal.text === wheel.to.text ? 1 : reverse ? -1 : 2
            const dt = Math.max(0, Math.min((now - last) / 1000, 0.05))
            last = now
            const rate = dest === 2 || dest === -1 ? 18 : 27
            const distance = wheel.position - dest
            const slope = wheel.velocity + rate * distance
            const decay = Math.exp(-rate * dt)
            wheel.position = dest + (distance + slope * dt) * decay
            wheel.velocity = (wheel.velocity - rate * slope * dt) * decay
            if (dest === 2 && wheel.position >= 1) {
                wheel.from = wheel.to
                wheel.to = goal
                wheel.position -= 1
            } else if (dest === -1 && wheel.position <= 0) {
                wheel.to = wheel.from
                wheel.from = goal
                wheel.position += 1
            }
            if ((dest === 0 && wheel.position < 0.002) || (dest === 1 && wheel.position > 0.998)) {
                settle()
                return
            }
            setRoll({ ...wheel })
            frame = requestAnimationFrame(tick)
        }
        start.current = () => {
            const next = target.current
            if (still) {
                settle()
                return
            }
            if (frame) {
                if (wheel.position < 0.03 && (next.index - wheel.from.index) * wheel.direction > 0) wheel.to = next
                return
            }
            if (next.text === wheel.from.text) {
                wheel.from = next
                return
            }
            wheel.direction = next.index >= wheel.from.index ? 1 : -1
            wheel.to = next
            last = performance.now()
            frame = requestAnimationFrame(tick)
        }
        return () => {
            cancelAnimationFrame(frame)
        }
    }, [])
    useLayoutEffect(() => {
        target.current = { text, index }
        start.current()
    }, [text, index])

    const before = Array.from(roll.from.text)
    const after = Array.from(roll.to.text)
    const aligned = before.length === after.length
    const blur = Math.min(1.05, Math.abs(roll.velocity) * 0.072)
    const style = (offset: number) => {
        const y = (offset - roll.position) * roll.direction
        return {
            transform: `translateY(${y * 84}%) scaleY(${1 - y * y * 0.15})`,
            opacity: Math.min(1, (1 - Math.abs(y)) * 2.5),
            filter: blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : undefined
        }
    }
    return (
        <span
            className='activity-ribbon__number'
            data-measure={roll.from.text.length > roll.to.text.length ? roll.from.text : roll.to.text}
        >
            <span className='activity-ribbon__digits'>
                {(aligned ? before : [roll.from.text]).map((char, i) => {
                    const next = aligned ? after[i] : roll.to.text
                    return (
                        <span className='activity-ribbon__glyph' key={i}>
                            {char === next ? (
                                char
                            ) : (
                                <>
                                    <span className='activity-ribbon__digit' style={style(0)}>
                                        {char}
                                    </span>
                                    <span className='activity-ribbon__ghost' style={style(1)} data-in={next} />
                                </>
                            )}
                        </span>
                    )
                })}
            </span>
        </span>
    )
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const px = (value: number) => Number(value.toFixed(2))
function trace(samples: number[]) {
    const values = samples.map(v => Math.max(0, v))
    const peak = values.reduce((max, v) => Math.max(v, max), 0) || 1
    const order = 10 ** Math.floor(Math.log10(peak))
    // Half steps keep the peak from floating far below the top guide.
    const top = Math.ceil(peak / (order / 2)) * (order / 2)
    const last = values.length - 1
    const y = values.map(v => 100 - (v / top) * 100)
    const tangent = y.map((v, i) => {
        const left = v - y[i - 1],
            right = y[i + 1] - v
        if (i === 0) return right
        if (i === last) return left
        return left * right > 0 ? (2 * left * right) / (left + right) : 0
    })
    const step = 1000 / Math.max(1, last)
    const d = y
        .map((v, i) => {
            if (i === 0) return `M0 ${px(v)}`
            return `C${px((i - 2 / 3) * step)} ${px(y[i - 1] + tangent[i - 1] / 3)} ${px((i - 1 / 3) * step)} ${px(v - tangent[i] / 3)} ${px(i * step)} ${px(v)}`
        })
        .join('')
    const sampleY = (f: number) => {
        if (last < 1) return y[0] ?? 100
        const i = Math.min(Math.floor(f * last), last - 1)
        const u = f * last - i
        return y[i] + (y[i + 1] - y[i]) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * tangent[i] - u * tangent[i + 1])
    }
    return { d: last === 0 ? `M0 ${y[0]}H1000` : d, sampleY, top }
}

export function ActivityRibbon({ data, label, unit, index, onIndexChange, children }: ActivityRibbonProps) {
    const n = data.length
    const formatValue = format.format
    const selected = clamp(index, n)
    const drag = useRef({ x: 0, moved: false })
    const [engaged, setEngaged] = useState(false)

    // Two lines, two scales: the weekly one reads against the left edge, the running total against the right.
    const graphic = useMemo(() => trace(data.map(p => p.value)), [data])
    const running = useMemo(() => trace(data.map(p => p.total)), [data])
    const mostMerged = useMemo(() => Math.max(1, ...data.map(p => p.merged)), [data])
    const id = useId().replace(/:/g, '')
    const plot = useRef<HTMLDivElement>(null)
    const fraction = n > 1 ? selected / (n - 1) : 0.5
    const progress = useRef(fraction)
    const layoutLabels = useRef<(fraction: number) => void>(() => {})
    useEffect(() => {
        const el = plot.current
        const stamp = el?.querySelector<HTMLElement>('[data-stamp]')
        if (!el || !stamp) return
        const ticks = Array.from(el.querySelectorAll<HTMLElement>('[data-tick]'))
        const resize = () => {
            const width = el.clientWidth,
                half = stamp.offsetWidth / 2,
                edge = Math.max(0, half - 12)
            // The pill grows with its text, so it is kept inside the plot by its own width.
            el.style.setProperty('--ac-edge', `${edge}px`)
            const boxes = ticks.map(tick => {
                const left = Number(tick.dataset.tick) * (width - tick.offsetWidth)
                return { tick, left, right: left + tick.offsetWidth }
            })
            layoutLabels.current = f => {
                const x = Math.min(width - edge, Math.max(edge, width * f))
                for (const { tick, left, right } of boxes) {
                    const gap = Math.max(left - x, x - right) - half
                    tick.style.opacity = String(Math.max(0, Math.min(1, (gap - 4) / 12)))
                }
            }
            layoutLabels.current(progress.current)
        }
        const observer = new ResizeObserver(resize)
        ;[el, stamp, ...ticks].forEach(target => observer.observe(target))
        resize()
        return () => {
            observer.disconnect()
            layoutLabels.current = () => {}
        }
    }, [n])
    useEffect(() => {
        const el = plot.current
        if (!el) return
        const still = prefersReducedMotion() || isLowPowerDevice()
        const from = progress.current
        const duration = still ? 0 : Math.min(260, 80 + Math.abs(from - fraction) * 350)
        let frame = 0
        const start = performance.now()
        function draw(now: number) {
            const t = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1
            const f = fraction + (from - fraction) * (1 - t) ** 3
            progress.current = f
            layoutLabels.current(f)
            el?.style.setProperty('--ac-x', `${f * 100}%`)
            el?.style.setProperty('--ac-y', `${graphic.sampleY(f)}%`)
            el?.style.setProperty('--ac-total-y', `${running.sampleY(f)}%`)
            if (t < 1 && from !== fraction) frame = requestAnimationFrame(draw)
        }
        draw(start)
        return () => cancelAnimationFrame(frame)
    }, [fraction, graphic, running])
    const current = data[selected]

    if (!current) return null
    const choose = (i: number) => {
        const next = clamp(i, n)
        if (selected === next) return
        onIndexChange(next)
    }
    const point = (e: PointerEvent<HTMLDivElement>) => {
        const bounds = e.currentTarget.getBoundingClientRect()
        if (bounds.width) choose(((n - 1) * (e.clientX - bounds.left)) / bounds.width)
    }
    const value = formatValue(current.value)
    const total = formatValue(current.total)

    const prev = data[selected - 1]?.value
    const delta = prev > 0 && !current.partial ? ((current.value - prev) / prev) * 100 : null
    const scale = [graphic.top, graphic.top / 2, 0]
    const totalScale = [running.top, running.top / 2, 0]
    const merged =
        current.merged > 0 ? `, ${current.merged} open-source pull request${current.merged === 1 ? '' : 's'} merged` : ''
    const labels = [...new Set([0, Math.floor(n / 2), n - 1])]
    return (
        <div
            className='activity-ribbon'
            style={
                {
                    '--ac-x': `${fraction * 100}%`,
                    '--ac-y': `${graphic.sampleY(fraction)}%`,
                    '--ac-total-y': `${running.sampleY(fraction)}%`
                } as CSSProperties
            }
        >
            <div className='activity-ribbon__header'>
                <span className='activity-ribbon__label'>
                    <svg
                        width='16'
                        height='16'
                        viewBox='0 0 16 16'
                        fill='none'
                        stroke='currentColor'
                        strokeWidth='1.6'
                        strokeLinecap='round'
                        aria-hidden='true'
                    >
                        <path d='M2 12V9m4 3V4m4 8V7m4 5V2' />
                    </svg>
                    {label}
                </span>
                <span className='activity-ribbon__caption'>
                    <i aria-hidden='true' />
                    Total so far
                </span>
            </div>
            <div className='activity-ribbon__line' aria-hidden='true'>
                <div className='activity-ribbon__week'>
                    <Readout index={selected} text={value} />
                    <span className='activity-ribbon__unit'>{unit}</span>
                    {delta !== null && (
                        <span
                            className='activity-ribbon__delta'
                            data-up={delta >= 0}
                            title={`${delta.toFixed(1)}% from the previous week`}
                        >
                            <svg
                                width='14'
                                height='14'
                                viewBox='0 0 16 16'
                                fill='none'
                                stroke='currentColor'
                                strokeWidth='1.65'
                                strokeLinecap='round'
                                strokeLinejoin='round'
                                aria-hidden='true'
                                style={{ transform: delta < 0 ? 'scaleY(-1)' : undefined }}
                            >
                                <path d={delta === 0 ? 'M2 8h12' : 'M1.5 11.5 6 7l3 3 5.5-6M10 4h4.5v4.5'} />
                            </svg>
                            {delta > 0 ? '+' : ''}
                            {delta.toFixed(1)}%
                        </span>
                    )}
                </div>
                <div className='activity-ribbon__total'>
                    <Readout index={selected} text={total} />
                </div>
            </div>
            <div className='activity-ribbon__chart'>
                <div className='activity-ribbon__scale' data-side='week' aria-hidden='true'>
                    {scale.map((v, i) => (
                        <span key={i}>{compact.format(v)}</span>
                    ))}
                    <span className='activity-ribbon__lane'>OSS</span>
                </div>
                <div
                    role='slider'
                    aria-label={label}
                    aria-valuetext={`${current.label}, ${value} ${unit}, ${total} in total${merged}`}
                    aria-valuenow={selected}
                    aria-valuemin={0}
                    aria-valuemax={n - 1}
                    tabIndex={0}
                    className='activity-ribbon__plot'
                    ref={plot}
                    data-engaged={engaged}
                    onKeyDown={e => {
                        const page = Math.max(1, Math.floor(n / 10))
                        const map: Record<string, number> = {
                            ArrowLeft: selected - 1,
                            ArrowDown: selected - 1,
                            ArrowUp: selected + 1,
                            ArrowRight: selected + 1,
                            Home: 0,
                            End: n - 1,
                            PageUp: selected + page,
                            PageDown: selected - page
                        }
                        if (Object.prototype.hasOwnProperty.call(map, e.key)) {
                            e.preventDefault()
                            choose(map[e.key])
                        }
                    }}
                    onPointerEnter={e => {
                        if (e.pointerType === 'mouse') setEngaged(true)
                    }}
                    onPointerMove={e => {
                        if (e.buttons && Math.abs(e.clientX - drag.current.x) > 6) drag.current.moved = true
                        if (e.pointerType === 'mouse' || e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
                    }}
                    onPointerDown={e => {
                        if (!e.isPrimary || e.button !== 0) return
                        drag.current = { x: e.clientX, moved: false }
                        e.currentTarget.setPointerCapture(e.pointerId)
                        setEngaged(true)
                        point(e)
                    }}
                    onClick={e => {
                        // Letting go of a scrub must not cycle the page accent.
                        if (drag.current.moved) e.stopPropagation()
                        drag.current.moved = false
                    }}
                    onPointerLeave={e => {
                        if (!e.currentTarget.hasPointerCapture(e.pointerId)) setEngaged(false)
                    }}
                    onLostPointerCapture={e => {
                        if (e.pointerType !== 'mouse' || !e.currentTarget.matches(':hover')) setEngaged(false)
                    }}
                    onFocus={e => {
                        if (e.currentTarget.matches(':focus-visible')) setEngaged(true)
                    }}
                    onBlur={() => setEngaged(false)}
                >
                    {scale.map((_, i) => (
                        <span aria-hidden='true' key={i} className='activity-ribbon__guide' style={{ top: `${i * 50}%` }} />
                    ))}
                    <svg
                        aria-hidden='true'
                        className='activity-ribbon__curve'
                        viewBox='0 0 1000 100'
                        preserveAspectRatio='none'
                        fill='none'
                    >
                        <defs>
                            <linearGradient id={id} x1='0' x2='0' y1='0' y2='100' gradientUnits='userSpaceOnUse'>
                                <stop stopColor='var(--ac-ink)' stopOpacity='.4' />
                                <stop offset='1' stopColor='var(--ac-ink)' stopOpacity='.015' />
                            </linearGradient>
                        </defs>
                        <path
                            d={running.d}
                            vectorEffect='non-scaling-stroke'
                            stroke='currentColor'
                            opacity='.16'
                            strokeWidth={TOTAL_STROKE}
                            strokeLinecap='round'
                            strokeLinejoin='round'
                        />
                        <path
                            d={graphic.d}
                            vectorEffect='non-scaling-stroke'
                            stroke='currentColor'
                            opacity='.23'
                            strokeWidth={STROKE}
                            strokeLinecap='round'
                            strokeLinejoin='round'
                        />
                        <g style={{ clipPath: 'inset(-10% calc(100% - var(--ac-x)) -10% -1%)' }}>
                            <path d={graphic.d + 'L1000 100H0Z'} fill={`url(#${id})`} />
                            <path
                                d={running.d}
                                vectorEffect='non-scaling-stroke'
                                stroke='currentColor'
                                opacity='.8'
                                strokeWidth={TOTAL_STROKE}
                                strokeLinecap='round'
                                strokeLinejoin='round'
                            />
                            <path
                                d={graphic.d}
                                vectorEffect='non-scaling-stroke'
                                stroke='var(--ac-ink)'
                                strokeWidth={STROKE}
                                strokeLinecap='round'
                                strokeLinejoin='round'
                            />
                        </g>
                    </svg>
                    <div className='activity-ribbon__hairline' aria-hidden='true' />
                    <div className='activity-ribbon__point' data-line='total' aria-hidden='true' />
                    <div className='activity-ribbon__point' aria-hidden='true' />
                    {/* Merged open-source pull requests: one dot per week, sized by area. */}
                    {data.map(
                        (p, i) =>
                            p.merged > 0 && (
                                <span
                                    aria-hidden='true'
                                    key={p.label}
                                    className='activity-ribbon__merge'
                                    data-on={i <= selected}
                                    data-now={i === selected}
                                    style={
                                        {
                                            left: `${(i / Math.max(1, n - 1)) * 100}%`,
                                            '--ac-size': Math.sqrt(p.merged / mostMerged).toFixed(3)
                                        } as CSSProperties
                                    }
                                />
                            )
                    )}
                    {labels.map(i => {
                        const at = n === 1 ? 0.5 : i / (n - 1)
                        return (
                            <span
                                aria-hidden='true'
                                data-tick={at}
                                className='activity-ribbon__tick'
                                key={i}
                                style={{ left: `${at * 100}%`, transform: `translateX(-${at * 100}%)`, opacity: 0 }}
                            >
                                {data[i].label}
                            </span>
                        )
                    })}
                    <span data-stamp='' className='activity-ribbon__stamp' aria-hidden='true'>
                        {current.label}
                        {current.merged > 0 && (
                            <b>
                                {current.merged} <span data-size='wide'>open-source</span>
                                <span data-size='narrow'>OSS</span> PR{current.merged === 1 ? '' : 's'}
                                <span data-size='wide'> merged</span>
                            </b>
                        )}
                    </span>
                </div>
                <div className='activity-ribbon__scale' aria-hidden='true'>
                    {totalScale.map((v, i) => (
                        <span key={i}>{compact.format(v)}</span>
                    ))}
                </div>
            </div>
            {children}
        </div>
    )
}
