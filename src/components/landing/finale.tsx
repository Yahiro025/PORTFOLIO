import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'

import { Fragment, useEffect, useRef, useState } from 'react'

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

// X's documented compose link opens a new message straight away.
const DM_URL = CONTACT.xUserId ? `https://x.com/messages/compose?recipient_id=${CONTACT.xUserId}` : CONTACT.x
const INVITE = [['Want', 'to', 'build'], ['something', 'together?']]

export const Finale: FC = (): ReactNode => {
    const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle')
    const wrapRef = useRef<HTMLElement>(null)
    const skyRef = useRef<HTMLDivElement>(null)
    const ringRef = useRef<HTMLDivElement>(null)
    const inviteRef = useRef<HTMLHeadingElement>(null)
    const orbRef = useRef<HTMLAnchorElement>(null)
    const emailRef = useRef<HTMLAnchorElement>(null)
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
        const sky = skyRef.current
        const ring = ringRef.current
        const orb = orbRef.current
        if (!wrap || !sky || !ring || !orb) return
        const staticMode = prefersReducedMotion() || isLowPowerDevice()
        let vh = window.innerHeight
        let flightStart = 0
        let stopFlight: (() => void) | null = null

        const setOrb = (raw: number) => {
            const g = clamp01(Number.isFinite(raw) ? raw : 0)
            const y = orbPath(g) * vh
            const scale = (R_SMALL + (R_LARGE - R_SMALL) * Math.pow(g, 1.6)) / R_LARGE
            orb.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
            orb.classList.toggle('is-live', g > 0)
            orb.classList.toggle('is-front', g >= ORB_PATH.apexAt)
            orb.classList.toggle('is-cta', g > 0.86)
        }

        // Reduced-motion and low-power devices render settled immediately with zero scroll-driven mutations.
        if (staticMode) {
            sky.style.transform = 'scaleY(1)'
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

        // One scaleY() raises the horizon curve and its glow together, with no per-frame clip-path.
        let rect: DOMRect | null = null
        let lastArc = ''
        let lastRingTransform = ''

        let settledJump = false
        const applyProgress = (raw: number, jumped: boolean) => {
            const e = clamp01(Number.isFinite(raw) ? raw : 0)
            const nextArc = `scaleY(${e.toFixed(3)})`
            if (nextArc !== lastArc) {
                lastArc = nextArc
                sky.style.transform = nextArc
            }

            const nextTransform = `scale(${(0.7 + 0.3 * e).toFixed(3)})`
            if (nextTransform !== lastRingTransform) {
                lastRingTransform = nextTransform
                ring.style.transform = nextTransform
            }

            // The question arrives in the dark, then the light comes up behind it.
            if (e > 0.4) inviteRef.current?.classList.add('is-risen')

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
            copyTimer.current = window.setTimeout(() => {
                copyTimer.current = null
                setCopy('idle')
            }, 2200)
        } catch {
            if (!mounted.current || !emailRef.current) return
            // Leaves the address selected, so a manual copy is one keystroke or long-press away.
            window.getSelection()?.selectAllChildren(emailRef.current)
            setCopy('failed')
        }
    }

    const [mailbox, domain] = CONTACT.email.split('@')

    return (
        <section ref={wrapRef} id='contact' aria-labelledby='contact-heading' className='finale'>
            {/* The night carries on above the horizon; the header turns clear over it, then solid again if the question scrolls beneath it. */}
            <div data-tone='sky' aria-hidden className='finale-clear' />
            <div data-tone='ink' aria-hidden className='finale-band' />
            <div ref={skyRef} aria-hidden className='finale-sky'>
                <svg viewBox='0 0 1000 140' preserveAspectRatio='none'>
                    <path d='M0,140 A900,415.5 0 0 1 1000,140 L1000,160 L0,160 Z' fill='var(--bone)' />
                </svg>
            </div>

            <h2 ref={inviteRef} id='contact-heading' className='finale-invite display font-bold'>
                {INVITE.map((words, row) => (
                    <span key={words[0]} className='finale-invite-row'>
                        {words.map((word, i) => (
                            <Fragment key={word}>
                                {i > 0 && ' '}
                                <span className='rise-mask'>
                                    <span className='rise' style={{ transitionDelay: `${((row * 3 + i) * 0.06).toFixed(2)}s` }}>{word}</span>
                                </span>
                            </Fragment>
                        ))}{' '}
                    </span>
                ))}
            </h2>

            <div data-tone='bone' className='finale-body'>
                <div className='finale-emblem'>
                    <div ref={ringRef} aria-hidden className='finale-ring' />
                    <a
                        ref={orbRef}
                        href={DM_URL}
                        target='_blank'
                        rel='noreferrer'
                        data-gravity-well
                        data-cursor-invert
                        className='finale-orb'
                        aria-label='DM me on X, @yahiro025'
                    >
                        <span aria-hidden>DM me<br /><em>on X</em></span>
                    </a>
                </div>

                <div className='finale-copy'>
                    <p className='finale-line'>I’m open to internships and freelance work.</p>
                    <a
                        ref={emailRef}
                        href={`mailto:${CONTACT.email}`}
                        className='finale-email display font-bold underline decoration-[0.06em] underline-offset-[0.16em] transition-[text-decoration-color] hover:decoration-[var(--ember)]'
                    >
                        {mailbox}<wbr />@{domain}
                    </a>

                    <div className='finale-actions'>
                        <button
                            type='button'
                            onClick={copyEmail}
                            className='inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-small font-semibold text-bone transition-[background-color,scale] duration-[160ms] ease-[var(--ease-out)] hover:bg-ink-2 active:scale-[0.97]'
                        >
                            {copy === 'done' ? <Check className='size-4' aria-hidden /> : <Copy className='size-4' aria-hidden />}
                            {/* Both labels share one cell, so the button never changes width. */}
                            <span className='grid text-left *:[grid-area:1/1]'>
                                <span className={cn(copy === 'done' && 'invisible')}>Copy email</span>
                                <span className={cn(copy !== 'done' && 'invisible')}>Copied</span>
                            </span>
                        </button>
                        <p role='status' className={cn('text-small', copy !== 'failed' && 'sr-only')}>
                            {copy === 'done' && 'Email address copied'}
                            {copy === 'failed' && 'Couldn’t copy. The address is selected for you.'}
                        </p>
                    </div>

                    <ul className='finale-links'>
                        {[
                            { label: 'LinkedIn', href: CONTACT.linkedin, note: 'in/bennett-payoyo' },
                            { label: 'GitHub', href: CONTACT.github, note: '@Yahiro025' },
                            { label: 'Resume', href: CONTACT.resume, note: 'PDF, 1 page' }
                        ].map(link => (
                            <li key={link.label}>
                                <a href={link.href} target='_blank' rel='noreferrer'>
                                    <span className='finale-link-label'>{link.label}</span>
                                    <span className='finale-link-note'>{link.note}</span>
                                    <ArrowUpRight className='size-5' aria-hidden />
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>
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
                    <p className={cn(state === 'end' && 'max-sm:hidden')}>© {time?.year ?? '2026'} <span className='font-semibold'>Bennett Payoyo</span></p>
                    <a href='#top' className={cn('inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap', state === 'end' && 'max-sm:order-1 max-sm:justify-self-end')}>
                        {state === 'end' ? <>Back to top <ArrowUp className='size-4' aria-hidden /></> : 'Scroll'}
                    </a>
                    {/* The closing screen already lists both profiles, so the end state gives the place and time instead. */}
                    {state === 'end' ? (
                        <p className='tabular whitespace-nowrap'>
                            {CONTACT.location.split(',')[0]}<span className='max-sm:hidden'>,{CONTACT.location.split(',')[1]}</span>
                            {time && <> · <time dateTime={time.dateTime}>{time.label}<span className='max-[359px]:hidden'> {time.offset}</span></time></>}
                        </p>
                    ) : (
                        <div className='flex items-center justify-end gap-4'>
                            <a href={CONTACT.github} target='_blank' rel='noreferrer' aria-label='GitHub profile' className='grid size-10 place-items-center rounded-full transition-colors hover:bg-bone/10'>
                                <Github className='size-5' aria-hidden />
                            </a>
                            <a href={CONTACT.linkedin} target='_blank' rel='noreferrer' aria-label='LinkedIn profile' className='grid size-10 place-items-center rounded-full transition-colors hover:bg-bone/10'>
                                <Linkedin className='size-5' aria-hidden />
                            </a>
                        </div>
                    )}
                </div>
            </footer>
        </>
    )
}
