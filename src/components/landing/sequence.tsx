import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { OpenSourceContribution, OpenSourceProps, OrbitCard } from '@/types'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, ChevronRight, X } from 'lucide-react'

import { cn, joinNames } from '@/lib/utils'
import { useRangeObserver } from '@/lib/hooks'
import { prefersReducedMotion, richMotion } from '@/lib/motion'
import { ORBIT_CARDS, projects } from '@/constants/client'

interface Caption {
    title: string
    detail: string
    href?: string
    hrefLabel?: string
    source?: string
}

const SLIDE_MS = 4200

const captionFor = (card: OrbitCard, contributions: OpenSourceContribution[]): Caption => {
    const project = projects.find(item => item.id === card.ref)
    if (project) {
        return {
            title: project.title,
            detail: card.label.split('·')[1]?.trim() ?? project.descriptor ?? '',
            href: project.liveUrl,
            hrefLabel: 'Open live site',
            source: project.sourceUrl
        }
    }
    const repo = contributions.find(item => item.id === card.ref)
    const pr = repo?.prs.find(item => item.number === card.prNumber)

    return {
        title: repo && pr ? `${repo.project} #${pr.number}` : card.label,
        detail: pr?.title ?? '',
        href: pr?.url,
        hrefLabel: 'Read the merged PR'
    }
}

const Word: FC<{ children: ReactNode; index: number }> = ({ children, index }): ReactNode => (
    <span className='rise-mask'>
        <span className='rise' style={{ transitionDelay: `${(index * 0.06).toFixed(3)}s` }}>{children}</span>
    </span>
)

const Manifesto: FC<OpenSourceProps> = ({ openSource }): ReactNode => (
    <>
        <div data-row className='mf-row'>
            <Word index={0}>Still</Word> <Word index={1}>in</Word> <Word index={2}>school.</Word>
        </div>
        <div data-row className='mf-row flex flex-wrap justify-between gap-x-[0.3em]'>
            <Word index={3}>Already</Word>
            <Word index={4}>upstream.</Word>
        </div>
        <div data-row className='mf-row'>
            <Word index={5}>Shipping</Word>{' '}
            <Word index={6}><s className='mf-strike text-ink/50 no-underline'>homework</s></Word>{' '}
            <Word index={7}>software.</Word>
        </div>
        <div data-row className='mf-foot mt-[4vh] grid items-end gap-6 md:grid-cols-12'>
            <p className='mf-close md:col-span-7'>
                <Word index={8}><span className='mf-underline'>Proof</span>,</Word> <Word index={9}>not</Word> <Word index={10}>promises.</Word>
            </p>
            <div className='mf-copy flex flex-col gap-3 text-body normal-case tracking-normal md:col-span-5 md:col-start-8 lg:col-span-4 lg:col-start-9'>
                <p>
                    Most student portfolios stop at mockups. Mine points at merged code: {openSource.prCount} pull requests accepted across {openSource.repoCount} open-source repositories totaling {openSource.stars} stars, including {joinNames(openSource.contributions.slice(0, 9).map(repo => repo.project))}.
                </p>
                <p>
                    At home I build for Bicol and for students like me, and I verify what I ship with regression tests, maintainer review and real deployments.
                </p>
            </div>
        </div>
    </>
)

const StaticStrip: FC<OpenSourceProps> = ({ openSource }): ReactNode => (
    <section aria-label='Project screens' className='tone-ink py-16'>
        <ul className='no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 sm:px-10'>
            {ORBIT_CARDS.filter(card => !card.id.endsWith('-m1')).slice(0, 10).map(card => {
                const caption = captionFor(card, openSource.contributions)

                return (
                    <li key={card.id} className='w-[82vw] max-w-[34rem] shrink-0 snap-center'>
                        <img
                            src={card.thumbSrc}
                            width={card.width}
                            height={card.height}
                            alt={card.label}
                            loading='lazy'
                            decoding='async'
                            className='w-full rounded-[14px] object-cover'
                        />
                        <p className='mt-3 text-lead font-semibold'>{caption.title}</p>
                        <p className='text-small text-muted-ink'>{caption.detail}</p>
                        {caption.href && (
                            <a href={caption.href} target='_blank' rel='noreferrer' className='link-underline mt-2 inline-flex items-center gap-1 text-small font-semibold'>
                                {caption.hrefLabel}
                                <ArrowUpRight className='size-4' aria-hidden />
                            </a>
                        )}
                    </li>
                )
            })}
        </ul>
    </section>
)

export const Sequence: FC<OpenSourceProps> = ({ openSource }): ReactNode => {
    const [rich, setRich] = useState<boolean | null>(null)
    const [focused, setFocused] = useState<OrbitCard | null>(null)
    const [slide, setSlide] = useState(0)
    const wrapRef = useRef<HTMLDivElement>(null)
    const stageRef = useRef<HTMLDivElement>(null)
    const floodRef = useRef<HTMLElement>(null)
    const discRef = useRef<HTMLDivElement>(null)
    const manifestRef = useRef<HTMLDivElement>(null)
    const ringFieldRef = useRef<HTMLDivElement>(null)
    const ringElRef = useRef<HTMLDivElement>(null)
    const ringSpinRef = useRef<HTMLDivElement>(null)
    const layerRef = useRef<HTMLDivElement>(null)
    const worldRef = useRef<HTMLDivElement>(null)
    const hintRef = useRef<HTMLDivElement>(null)
    const overlayRef = useRef<HTMLDivElement>(null)
    const openFocusRef = useRef<(index: number) => void>(() => {})
    const closeFocusRef = useRef<() => void>(() => {})
    const placeFocusRef = useRef<() => void>(() => {})
    const slideCountRef = useRef(0)
    const floodJobRef = useRef<FrameJob>({})

    useRangeObserver(wrapRef, {
        read: () => floodJobRef.current.read?.(),
        write: () => floodJobRef.current.write?.()
    }, '100% 0px')

    useEffect(() => setRich(richMotion()), [])

    // Words rise, the strike and underline draw: once, on entry, in both modes.
    useEffect(() => {
        const manifest = manifestRef.current
        if (!manifest) return
        let strikeTimer = 0
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            manifest.classList.add('is-risen')
            strikeTimer = window.setTimeout(() => manifest.classList.add('is-struck'), 600)
            observer.disconnect()
        }, { rootMargin: '0px 0px -25% 0px' })
        observer.observe(manifest)

        return () => {
            window.clearTimeout(strikeTimer)
            observer.disconnect()
        }
    }, [])

    // Pause the manifesto ring spin while out of view.
    useEffect(() => {
        const flood = floodRef.current
        if (!flood) return
        const observer = new IntersectionObserver(([entry]) => {
            flood.classList.toggle('is-offscreen', !entry.isIntersecting)
        })
        observer.observe(flood)

        return () => observer.disconnect()
    }, [])

    // The focus overlay mounts after state changes; place it once it exists.
    useEffect(() => {
        if (focused) placeFocusRef.current()
    }, [focused])

    // Lazy-load the 3D orbit sphere runtime ONLY on capable desktop devices.
    useEffect(() => {
        if (!rich) return
        const wrap = wrapRef.current
        const stage = stageRef.current
        const flood = floodRef.current
        const disc = discRef.current
        const manifest = manifestRef.current
        const ringField = ringFieldRef.current
        const ringEl = ringElRef.current
        const ringSpin = ringSpinRef.current
        const layer = layerRef.current
        const world = worldRef.current
        const hint = hintRef.current
        if (!wrap || !stage || !flood || !disc || !manifest || !ringField || !ringEl || !ringSpin || !layer || !world || !hint) return

        let disposed = false
        let cleanup: (() => void) | null = null

        void import('@/components/landing/orbit-runtime').then(({ mountOrbitStage }) => {
            if (disposed) return
            cleanup = mountOrbitStage({
                wrap,
                stage,
                flood,
                disc,
                manifest,
                ringField,
                ringEl,
                ringSpin,
                layer,
                world,
                hint,
                getOverlay: () => overlayRef.current,
                getSlideCount: () => slideCountRef.current,
                setFocused,
                stepSlide: delta => setSlide(index => {
                    const total = slideCountRef.current
                    return total > 0 ? (index + delta + total) % total : 0
                }),
                registerFloodJob: job => { floodJobRef.current = job },
                registerControls: controls => {
                    openFocusRef.current = controls.openFocus
                    closeFocusRef.current = controls.closeFocus
                    placeFocusRef.current = controls.placeFocus
                }
            })
        })

        return () => {
            disposed = true
            cleanup?.()
        }
    }, [rich])

    // A focused frame plays the rest of its project's screens, like a short film strip.
    const slides = useMemo(() => focused
        ? [focused, ...ORBIT_CARDS.filter(card => card.ref === focused.ref && card.id !== focused.id)]
        : [], [focused])

    useEffect(() => {
        slideCountRef.current = slides.length
        setSlide(0)
        if (slides.length < 2 || prefersReducedMotion()) return
        const timer = window.setInterval(() => setSlide(index => (index + 1) % slides.length), SLIDE_MS)

        return () => window.clearInterval(timer)
    }, [slides])

    const current = slides[slide] ?? focused
    const caption = current ? captionFor(current, openSource.contributions) : null

    return (
        <>
            <div ref={wrapRef} id='manifest' className={cn('seq relative', rich && 'is-rich')}>
                <svg aria-hidden viewBox='0 0 1000 160' preserveAspectRatio='none' className='seq-curve relative z-[3] -mt-px block h-[10vh] w-full overflow-visible'>
                    <path d='M0,160 L0,48 Q500,0 1000,48 L1000,160 Z' className='fill-[var(--ember)]' />
                </svg>

                <div ref={stageRef} data-tone='ember' className='seq-stage relative'>
                    <div ref={layerRef} aria-hidden className='orbit-layer'>
                        <div ref={worldRef} className='orbit-world' />
                    </div>

                    <div ref={discRef} aria-hidden className='seq-disc' />

                    <section ref={floodRef} aria-label='Manifesto' className='seq-flood tone-ember relative z-20'>
                        <div ref={ringFieldRef} aria-hidden className='mf-ring-field'>
                            <div ref={ringElRef} className='mf-ring' />
                            <div ref={ringSpinRef} className='mf-ring-spin'>
                                <div className='mf-ring-track'>
                                    <i className='mf-sat' />
                                </div>
                            </div>
                        </div>
                        <div ref={manifestRef} className='manifesto display relative text-display font-extrabold uppercase tracking-[-0.03em]'>
                            <Manifesto openSource={openSource} />
                        </div>
                    </section>

                    <div ref={hintRef} aria-hidden className='orbit-hint pointer-events-none absolute left-1/2 top-1/2 z-40 -translate-x-1/2 -translate-y-1/2 text-center text-small font-bold uppercase leading-[0.95] text-ink opacity-0'>
                        <span className='block'>Drag</span>
                        <span className='block'>to</span>
                        <span className='block'>orbit</span>
                    </div>

                    {rich && (
                        <div className='sr-only focus-within:not-sr-only focus-within:absolute focus-within:left-5 focus-within:top-20 focus-within:z-50 focus-within:flex focus-within:flex-wrap focus-within:gap-2 focus-within:rounded-2xl focus-within:bg-ink/95 focus-within:p-3'>
                            {ORBIT_CARDS.map((card, index) => (
                                <button
                                    key={card.id}
                                    type='button'
                                    onClick={() => openFocusRef.current(index)}
                                    className='rounded-full border border-bone/35 px-3 py-2 text-small font-semibold text-bone transition-colors hover:border-bone hover:bg-bone hover:text-ink'
                                >
                                    {card.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {focused && caption && current && (
                <>
                    <div ref={overlayRef} className='orbit-focus fixed z-50 overflow-hidden rounded-[14px] bg-ink-2 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.75)]'>
                        {slides.map((card, index) => (
                            <img
                                key={card.id}
                                src={card.src}
                                width={card.width}
                                height={card.height}
                                alt={index === slide ? card.label : ''}
                                className={cn('orbit-slide absolute inset-0 size-full object-contain', index === slide && 'is-on')}
                            />
                        ))}
                    </div>
                    <div
                        role='dialog'
                        aria-modal='true'
                        aria-label={current?.label}
                        className='orbit-caption fixed inset-x-0 bottom-[5vh] z-50 mx-auto flex w-[min(92vw,44rem)] flex-wrap items-end justify-between gap-4 text-bone'
                    >
                        <div className='min-w-0'>
                            <p className='text-title font-semibold tracking-[-0.02em]'>{caption.title}</p>
                            <p className='text-small text-muted-ink'>{caption.detail}</p>
                            {slides.length > 1 && (
                                <div className='mt-3 flex items-center gap-3'>
                                    <span className='orbit-progress' key={`${current?.id}-${slide}`} />
                                    <span className='font-mono text-data tabular text-muted-ink'>{slide + 1} / {slides.length}</span>
                                    <button
                                        type='button'
                                        onClick={() => setSlide(index => (index + 1) % slides.length)}
                                        aria-label='Next screen'
                                        className='grid size-10 place-items-center rounded-full border border-bone/35 transition-colors hover:border-bone hover:bg-bone hover:text-ink'
                                    >
                                        <ChevronRight className='size-4' aria-hidden />
                                    </button>
                                </div>
                            )}
                        </div>
                        <div className='flex flex-wrap items-center gap-2'>
                            {caption.href && (
                                <a href={caption.href} target='_blank' rel='noreferrer' className='inline-flex items-center gap-1.5 rounded-full bg-ember px-4 py-2.5 text-small font-semibold text-ink transition-colors hover:bg-ember-hot'>
                                    {caption.hrefLabel}
                                    <ArrowUpRight className='size-4' aria-hidden />
                                </a>
                            )}
                            {caption.source && (
                                <a href={caption.source} target='_blank' rel='noreferrer' className='inline-flex items-center gap-1.5 rounded-full border border-bone/35 px-4 py-2.5 text-small font-semibold transition-colors hover:border-bone hover:bg-bone hover:text-ink'>
                                    Source
                                    <ArrowUpRight className='size-4' aria-hidden />
                                </a>
                            )}
                            <a href='#work' onClick={() => closeFocusRef.current()} className='inline-flex items-center gap-1.5 rounded-full border border-bone/35 px-4 py-2.5 text-small font-semibold transition-colors hover:border-bone hover:bg-bone hover:text-ink'>
                                Case notes
                                <ArrowDown className='size-4' aria-hidden />
                            </a>
                            <button
                                type='button'
                                autoFocus
                                onClick={() => closeFocusRef.current()}
                                aria-label='Close preview'
                                className='grid size-10 place-items-center rounded-full border border-bone/35 transition-colors hover:border-bone hover:bg-bone hover:text-ink'
                            >
                                <X className='size-4' aria-hidden />
                            </button>
                        </div>
                    </div>
                </>
            )}

            {rich === false && <StaticStrip openSource={openSource} />}
        </>
    )
}
