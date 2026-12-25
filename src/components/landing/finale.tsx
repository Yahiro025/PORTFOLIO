import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'

import { useEffect, useRef, useState } from 'react'

import {
    ArrowUp,
    ArrowUpRight,
    Check,
    Copy,
    Github,
    Linkedin
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { addLoop, requestFrame } from '@/lib/frame'
import { useManilaTime, useRangeObserver } from '@/lib/hooks'
import { clamp01, isLowPowerDevice, prefersReducedMotion } from '@/lib/motion'
import { orbPath, ORB_PATH } from '@/lib/physics'
import { CONTACT } from '@/constants/client'

// Orb flight, in viewport heights relative to the ring's centre.
const FLIGHT_MS = 1500
const R_SMALL = 0.02
const R_LARGE = 0.125

export const Finale: FC = (): ReactNode => {
    const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle')
    const time = useManilaTime()
    const wrapRef = useRef<HTMLElement>(null)
    const arcRef = useRef<SVGSVGElement>(null)
    const ringRef = useRef<HTMLDivElement>(null)
    const orbRef = useRef<HTMLAnchorElement>(null)
    const jobRef = useRef<FrameJob>({})
    const copyTimer = useRef<number | null>(null)
    const mounted = useRef(true)

    useRangeObserver(wrapRef, { read: () => jobRef.current.read?.(), write: () => jobRef.current.write?.() }, '100% 0px')

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false
            if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
            copyTimer.current = null
        }
    }, [])

    useEffect(() => {
        const wrap = wrapRef.current
        const arc = arcRef.current
        const ring = ringRef.current
        const orb = orbRef.current
        if (!wrap || !arc || !ring || !orb) return
        const staticMode = prefersReducedMotion() || isLowPowerDevice()
        let vh = window.innerHeight
        let flightStart = 0
        let stopFlight: (() => void) | null = null

        const setOrb = (raw: number) => {
            const g = clamp01(Number.isFinite(raw) ? raw : 0)
            const y = orbPath(g) * vh
            const scale = (R_SMALL + (R_LARGE - R_SMALL) * Math.pow(g, 1.6)) / R_LARGE
            orb.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
            orb.classList.toggle('is-front', g >= ORB_PATH.apexAt)
            orb.classList.toggle('is-cta', g > 0.86)
        }

        // Reduced-motion and low-power devices render settled immediately with zero scroll-driven mutations.
        if (staticMode) {
            arc.style.transform = 'scaleY(1)'
            ring.style.opacity = '1'
            ring.style.transform = 'scale(1)'
            setOrb(1)

            return
        }

        const flightJob: FrameJob = {
            read: () => {
                vh = window.innerHeight
            },
            write: () => {
                const g = clamp01((performance.now() - flightStart) / FLIGHT_MS)
                setOrb(g)
                if (g >= 1) {
                    stopFlight?.()
                    stopFlight = null
                }
            }
        }
        const launch = () => {
            if (flightStart) return
            flightStart = performance.now()
            stopFlight = addLoop(flightJob)
        }
        const recall = () => {
            if (!flightStart) return
            stopFlight?.()
            stopFlight = null
            flightStart = 0
            setOrb(0)
        }

        // GPU-composited scaleY() horizon curve instead of per-frame full-viewport clip-path.
        let rect: DOMRect | null = null
        let lastArc = ''
        let lastRingOpacity = ''
        let lastRingTransform = ''

        let settledJump = false
        const applyProgress = (raw: number, jumped: boolean) => {
            const e = clamp01(Number.isFinite(raw) ? raw : 0)
            const nextArc = `scaleY(${e.toFixed(3)})`
            if (nextArc !== lastArc) {
                lastArc = nextArc
                arc.style.transform = nextArc
            }

            const nextOpacity = e.toFixed(2)
            if (nextOpacity !== lastRingOpacity) {
                lastRingOpacity = nextOpacity
                ring.style.opacity = nextOpacity
            }

            const nextTransform = `scale(${(0.7 + 0.3 * e).toFixed(3)})`
            if (nextTransform !== lastRingTransform) {
                lastRingTransform = nextTransform
                ring.style.transform = nextTransform
            }

            // Anchor jumps directly into #contact or the bottom settle the CTA orb immediately.
            if (jumped && e >= 0.85 && !flightStart) {
                settledJump = true
                flightStart = -1
                setOrb(1)
                return
            }
            if (e > 0.85) launch()
            else if (e < 0.75) {
                settledJump = false
                recall()
            }
        }

        const job: FrameJob = {
            read: () => {
                rect = wrap.getBoundingClientRect()
                vh = window.innerHeight
            },
            write: () => {
                if (!rect) return
                const span = vh * 0.9
                const t = span > 0 ? clamp01((vh * 1.1 - rect.top) / span) : 0
                const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
                applyProgress(e, !settledJump && rect.top <= 40)
            }
        }
        jobRef.current = job
        setOrb(0)

        let resizeTimer = 0
        let frameCancel: (() => void) | null = null
        const onResize = () => {
            window.clearTimeout(resizeTimer)
            resizeTimer = window.setTimeout(() => {
                frameCancel?.()
                frameCancel = requestFrame(job)
            }, 120)
        }
        window.addEventListener('resize', onResize, { passive: true })

        return () => {
            window.removeEventListener('resize', onResize)
            window.clearTimeout(resizeTimer)
            frameCancel?.()
            jobRef.current = {}
            stopFlight?.()
        }
    }, [])

    const copyEmail = async () => {
        if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
        copyTimer.current = null
        try {
            await navigator.clipboard.writeText(CONTACT.email)
            if (!mounted.current) return
            setCopy('done')
        } catch {
            if (!mounted.current) return
            setCopy('failed')
        }
        if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
        copyTimer.current = window.setTimeout(() => {
            copyTimer.current = null
            setCopy('idle')
        }, 2200)
    }

    return (
        <section ref={wrapRef} id='contact' data-tone='bone' className='finale relative bg-bone'>
            <div className='relative bg-bone'>
                <div className='finale-stage sticky top-0 h-[100svh] overflow-hidden bg-bone'>
                    <svg
                        ref={arcRef}
                        aria-hidden
                        viewBox='0 0 1000 140'
                        preserveAspectRatio='none'
                        className='pointer-events-none absolute inset-x-0 top-0 z-[2] h-[14vw] max-h-[180px] w-full origin-top'
                    >
                        <path d='M0,0 L1000,0 L1000,140 Q500,0 0,140 Z' fill='var(--ink)' />
                    </svg>
                    <div ref={ringRef} aria-hidden className='finale-ring' />
                    <a
                        ref={orbRef}
                        href={`mailto:${CONTACT.email}?subject=Let%E2%80%99s%20build%20something`}
                        data-gravity-well
                        data-cursor-invert
                        className='finale-orb'
                        aria-label={`Email Bennett at ${CONTACT.email}`}
                    >
                        <span aria-hidden>Let’s<br /><em>talk!</em></span>
                    </a>
                    <p className='absolute inset-x-0 top-[14svh] z-[2] px-5 text-center text-lead text-muted-bone'>
                        Internships, freelance builds, or an open-source bug you want fixed.
                    </p>
                </div>

                <div aria-hidden className='h-[45svh] bg-bone' />
            </div>

            <div className='relative -mt-px bg-bone px-5 pb-28 pt-12 text-ink sm:px-10'>
                <div className='flex flex-col items-center gap-6 text-center'>
                    <a
                        href={`mailto:${CONTACT.email}`}
                        className='display break-all text-heading font-bold underline decoration-[0.06em] underline-offset-[0.16em] transition-[text-decoration-color] hover:decoration-[var(--ember)]'
                    >
                        {CONTACT.email}
                    </a>
                    <button
                        type='button'
                        onClick={copyEmail}
                        className='inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-small font-semibold text-bone transition-[background-color,scale] duration-[160ms] ease-[var(--ease-out)] hover:bg-ink-2 active:scale-[0.97]'
                    >
                        {copy === 'done' ? <Check className='size-4' aria-hidden /> : <Copy className='size-4' aria-hidden />}
                        {copy === 'done' ? 'Copied' : copy === 'failed' ? 'Copy blocked, select the address' : 'Copy email'}
                    </button>
                    <span className='sr-only' aria-live='polite'>{copy === 'done' ? 'Email address copied' : ''}</span>
                </div>

                <ul className='mx-auto mt-16 grid max-w-5xl border-t border-bone-line sm:grid-cols-3'>
                    {[
                        { label: 'LinkedIn', href: CONTACT.linkedin, note: 'in/bennett-payoyo' },
                        { label: 'GitHub', href: CONTACT.github, note: '@Yahiro025' },
                        { label: 'Resume', href: CONTACT.resume, note: 'PDF · 1 page' }
                    ].map(link => (
                        <li key={link.label} className='border-b border-bone-line sm:border-b-0 sm:border-r sm:px-6 sm:first:pl-0 sm:last:border-r-0 sm:last:pr-0'>
                            <a href={link.href} target='_blank' rel='noreferrer' className='group flex items-center justify-between gap-4 py-6'>
                                <span className='flex flex-col'>
                                    <span className='text-title font-bold tracking-[-0.02em]'>{link.label}</span>
                                    <span className='text-small text-muted-bone'>{link.note}</span>
                                </span>
                                <ArrowUpRight className='size-6 transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1' aria-hidden />
                            </a>
                        </li>
                    ))}
                </ul>

                <p className='mt-12 text-center text-small text-muted-bone tabular'>
                    {CONTACT.location}
                    {time && (
                        <>
                            {' · '}
                            <time dateTime={time.dateTime}>
                                {time.date} · {time.label}
                                {time.offset && <> {time.offset}</>}
                            </time>
                        </>
                    )}
                </p>
            </div>
        </section>
    )
}

// Present at the very top and the very end; driven by IntersectionObserver with zero scroll work.
export const SiteFooter: FC = (): ReactNode => {
    const [state, setState] = useState<'top' | 'end' | 'hidden'>('top')
    const endSentinelRef = useRef<HTMLDivElement>(null)
    const time = useManilaTime()

    useEffect(() => {
        const topSentinel = document.getElementById('top-sentinel')
        const endSentinel = endSentinelRef.current
        if (!topSentinel || !endSentinel || typeof IntersectionObserver === 'undefined') return

        let atTop = window.scrollY <= 24
        let atEnd = false

        const sync = () => {
            setState(atTop ? 'top' : atEnd ? 'end' : 'hidden')
        }

        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (entry.target === topSentinel) atTop = entry.isIntersecting
                else if (entry.target === endSentinel) atEnd = entry.isIntersecting
            }
            sync()
        }, { rootMargin: '0px 0px 24px 0px' })

        observer.observe(topSentinel)
        observer.observe(endSentinel)

        return () => observer.disconnect()
    }, [])

    return (
        <>
            <div ref={endSentinelRef} aria-hidden className='pointer-events-none h-px w-full' />
            <footer className={cn('site-footer', state !== 'hidden' && 'is-visible', state === 'end' && 'is-end')}>
                <div aria-hidden className='site-footer-tick'><i /></div>
                <div className='site-footer-row'>
                    <p>© {time?.year ?? '2026'} <span className='font-semibold'>Bennett Payoyo</span></p>
                    <a href='#top' className='inline-flex items-center gap-1.5'>
                        {state === 'end' ? <>Back to top <ArrowUp className='size-4' aria-hidden /></> : 'Scroll'}
                    </a>
                    <div className='flex items-center justify-end gap-4'>
                        <a href={CONTACT.github} target='_blank' rel='noreferrer' aria-label='GitHub profile' className='grid size-10 place-items-center rounded-full transition-colors hover:bg-bone/10'>
                            <Github className='size-5' aria-hidden />
                        </a>
                        <a href={CONTACT.linkedin} target='_blank' rel='noreferrer' aria-label='LinkedIn profile' className='grid size-10 place-items-center rounded-full transition-colors hover:bg-bone/10'>
                            <Linkedin className='size-5' aria-hidden />
                        </a>
                    </div>
                </div>
            </footer>
        </>
    )
}
