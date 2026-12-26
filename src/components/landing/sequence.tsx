import type { FC, ReactNode } from 'react'
import type { InfiniteMenuHandle, InfiniteMenuItem } from '@/components/landing/infinite-menu'
import type { FrameJob } from '@/lib/frame'
import type { OpenSourceContribution, OpenSourceProps, OrbitCard } from '@/types'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, ChevronRight, X } from 'lucide-react'

import { cn, joinNames } from '@/lib/utils'
import { addLoop } from '@/lib/frame'
import { useRangeObserver } from '@/lib/hooks'
import { isLowPowerDevice, prefersReducedMotion, richMotion } from '@/lib/motion'
import { tileCrop, tileSrc } from '@/lib/orbit-items'
import { curveAt } from '@/lib/physics'
import { ORBIT_CARDS, projects } from '@/constants/client'

const InfiniteMenu = dynamic(() => import('@/components/landing/infinite-menu').then(mod => mod.InfiniteMenu), { ssr: false })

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
    <section aria-label='Project screens' data-tone='ink' className='tone-ink py-16'>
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

// Phones and tablets get the same sphere in the page flow: swipe across to spin it, up or down to keep scrolling.
const TouchMenu: FC<{ items: InfiniteMenuItem[]; onUnavailable: () => void }> = ({ items, onUnavailable }): ReactNode => {
    const rootRef = useRef<HTMLElement>(null)
    const menuRef = useRef<InfiniteMenuHandle | null>(null)
    const shownRef = useRef(false)
    const [near, setNear] = useState(false)

    const start = () => {
        if (!shownRef.current || !menuRef.current) return
        menuRef.current.playIntro()
        menuRef.current.setRunning(true)
    }

    useEffect(() => {
        const root = rootRef.current
        if (!root) return
        const loader = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            setNear(true)
            loader.disconnect()
        }, { rootMargin: '100% 0px' })
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.intersectionRatio >= 0.3 && !shownRef.current) {
                shownRef.current = true
                start()
            } else if (!entry.isIntersecting && shownRef.current) {
                shownRef.current = false
                menuRef.current?.setRunning(false)
            }
        }, { threshold: [0, 0.3] })
        loader.observe(root)
        observer.observe(root)

        return () => {
            loader.disconnect()
            observer.disconnect()
        }
    }, [])

    return (
        <section ref={rootRef} aria-label='Project screens' data-tone='ink' className='tone-ink h-[86svh]'>
            {near && (
                <InfiniteMenu
                    items={items}
                    scrollable
                    onReady={handle => {
                        menuRef.current = handle
                        start()
                    }}
                    onUnavailable={onUnavailable}
                />
            )}
        </section>
    )
}

export const Sequence: FC<OpenSourceProps> = ({ openSource }): ReactNode => {
    const [rich, setRich] = useState<boolean | null>(null)
    // Whether this device gets the sphere, and whether it is close enough to be worth loading.
    const [sphere, setSphere] = useState(false)
    const [near, setNear] = useState(false)
    const [focused, setFocused] = useState<OrbitCard | null>(null)
    const [slide, setSlide] = useState(0)
    const wrapRef = useRef<HTMLDivElement>(null)
    const curveRef = useRef<SVGPathElement>(null)
    const stageRef = useRef<HTMLDivElement>(null)
    const floodRef = useRef<HTMLElement>(null)
    const discRef = useRef<HTMLDivElement>(null)
    const manifestRef = useRef<HTMLDivElement>(null)
    const ringFieldRef = useRef<HTMLDivElement>(null)
    const ringElRef = useRef<HTMLDivElement>(null)
    const ringSpinRef = useRef<HTMLDivElement>(null)
    const satRef = useRef<HTMLElement>(null)
    const layerRef = useRef<HTMLDivElement>(null)
    const menuRef = useRef<InfiniteMenuHandle | null>(null)
    const hintRef = useRef<HTMLDivElement>(null)
    const overlayRef = useRef<HTMLDivElement>(null)
    const openFocusRef = useRef<(index: number) => void>(() => {})
    const closeFocusRef = useRef<() => void>(() => {})
    const placeFocusRef = useRef<() => void>(() => {})
    const syncMenuRef = useRef<() => void>(() => {})
    const slideCountRef = useRef(0)
    const floodJobRef = useRef<FrameJob>({})

    useRangeObserver(wrapRef, {
        read: () => floodJobRef.current.read?.(),
        write: () => floodJobRef.current.write?.()
    }, '100% 0px')

    useEffect(() => {
        setRich(richMotion())
        setSphere(!prefersReducedMotion() && !isLowPowerDevice())
    }, [])

    useEffect(() => {
        const wrap = wrapRef.current
        if (!wrap || !rich) return
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            setNear(true)
            observer.disconnect()
        }, { rootMargin: '0px 0px -15% 0px' })
        observer.observe(wrap)

        return () => observer.disconnect()
    }, [rich])

    const items = useMemo<InfiniteMenuItem[]>(() => ORBIT_CARDS.map(card => {
        const caption = captionFor(card, openSource.contributions)

        return {
            image: tileSrc(card),
            detail: card.src,
            crop: tileCrop(card),
            group: card.ref,
            title: caption.title,
            description: caption.detail,
            link: caption.href ?? caption.source
        }
    }), [openSource])

    // Words rise, the strike and underline draw on entry, and reset when scrolled back above.
    useEffect(() => {
        const manifest = manifestRef.current
        if (!manifest) return
        let strikeTimer = 0
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                window.clearTimeout(strikeTimer)
                manifest.classList.add('is-risen')
                strikeTimer = window.setTimeout(() => manifest.classList.add('is-struck'), 600)
            } else if (entry.boundingClientRect.top > 0) {
                window.clearTimeout(strikeTimer)
                manifest.classList.remove('is-risen', 'is-struck')
            }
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

    // The flood's top edge lands like jelly on both desktop and mobile, then stops its RAF loop.
    useEffect(() => {
        const path = curveRef.current
        if (!path) return
        const render = (v: number) => path.setAttribute('d', `M0,160 L0,0 Q500,${v.toFixed(1)} 1000,0 L1000,160 Z`)
        render(0)
        if (prefersReducedMotion() || isLowPowerDevice()) return
        let t = 0
        let dir = 0
        let dt = 0
        let last = 0
        let stop: (() => void) | null = null
        const job: FrameJob = {
            read: () => {
                const now = performance.now()
                dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 1 / 60
                last = now
            },
            write: () => {
                t = Math.max(0, Math.min(1.3, t + dir * dt))
                render(curveAt(t))
                if ((dir > 0 && t >= 1.3) || (dir < 0 && t <= 0)) {
                    stop?.()
                    stop = null
                    dir = 0
                    last = 0
                }
            }
        }
        const go = (next: 1 | -1) => {
            if (next > 0 && t >= 1.3 && dir >= 0) return
            if (next < 0 && t <= 0 && dir <= 0) return
            dir = next
            if (!stop) {
                last = 0
                stop = addLoop(job)
            }
        }
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) go(1)
            else if (entry.boundingClientRect.top > 0) go(-1)
            else if (stop) {
                stop()
                stop = null
                t = 1.3
                dir = 0
                last = 0
                render(0)
            }
        }, { rootMargin: '0px 0px -15% 0px' })
        observer.observe(path.ownerSVGElement ?? path)

        return () => {
            observer.disconnect()
            stop?.()
        }
    }, [])

    // The ring's satellite leans toward the cursor on fine pointers, stopping once settled.
    useEffect(() => {
        const sat = satRef.current
        const flood = floodRef.current
        if (!sat || !flood || !window.matchMedia('(pointer: fine)').matches) return
        if (prefersReducedMotion() || isLowPowerDevice()) return
        const NEAR = 260
        const FORCE = 0.95
        const MAX = 80
        let px = 0
        let py = 0
        let inside = false
        let floodInView = false
        let x = 0
        let y = 0
        let rect: DOMRect | null = null
        let stop: (() => void) | null = null
        const job: FrameJob = {
            read: () => {
                rect = sat.getBoundingClientRect()
            },
            write: () => {
                if (!rect) return
                const onScreen = rect.bottom > 0 && rect.top < window.innerHeight && rect.width > 0
                const restX = rect.left + rect.width / 2 - x
                const restY = rect.top + rect.height / 2 - y
                let tx = 0
                let ty = 0
                if (inside && onScreen) {
                    const dx = px - restX
                    const dy = py - restY
                    const d = Math.hypot(dx, dy)
                    if (d > 0.5 && d < NEAR) {
                        const reach = Math.min(d * FORCE * (1 - d / NEAR), MAX)
                        tx = dx / d * reach
                        ty = dy / d * reach
                    }
                }
                const k = tx || ty ? 0.055 : 0.018
                x += (tx - x) * k
                y += (ty - y) * k
                const strength = Math.min(1, Math.hypot(x, y) / (FORCE * NEAR / 4))
                sat.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
                sat.style.scale = (1 + strength * 0.12).toFixed(3)
                if (!(inside && onScreen) && Math.hypot(x, y) <= 0.3) {
                    stop?.()
                    stop = null
                }
            }
        }
        const wake = () => {
            if (!stop) stop = addLoop(job)
        }
        const floodObserver = new IntersectionObserver(([entry]) => {
            floodInView = entry.isIntersecting
            if (!floodInView) inside = false
        })
        floodObserver.observe(flood)
        const onMove = (event: PointerEvent) => {
            px = event.clientX
            py = event.clientY
            inside = true
            floodInView = true
            wake()
        }
        const onLeave = () => {
            inside = false
        }
        const onScroll = () => {
            if (inside && floodInView) wake()
        }
        flood.addEventListener('pointermove', onMove, { passive: true })
        flood.addEventListener('pointerleave', onLeave)
        window.addEventListener('scroll', onScroll, { passive: true })

        return () => {
            stop?.()
            floodObserver.disconnect()
            flood.removeEventListener('pointermove', onMove)
            flood.removeEventListener('pointerleave', onLeave)
            window.removeEventListener('scroll', onScroll)
            sat.style.translate = ''
            sat.style.scale = ''
        }
    }, [])

    // The focus overlay mounts after state changes; place it once it exists.
    useEffect(() => {
        if (focused) placeFocusRef.current()
    }, [focused])

    // The scroll choreography loads only on capable desktop devices.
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
        const hint = hintRef.current
        if (!wrap || !stage || !flood || !disc || !manifest || !ringField || !ringEl || !ringSpin || !layer || !hint) return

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
                hint,
                getMenu: () => menuRef.current,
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
                    syncMenuRef.current = controls.sync
                    controls.sync()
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
                <svg aria-hidden viewBox='0 0 1000 160' preserveAspectRatio='none' className='seq-curve relative z-[3] -my-px block h-[12vh] w-full overflow-visible'>
                    <path ref={curveRef} d='M0,160 L0,0 Q500,0 1000,0 L1000,160 Z' className='fill-[var(--ember)]' />
                </svg>

                <div ref={stageRef} data-tone='ember' className='seq-stage relative'>
                    <div ref={layerRef} className={cn('orbit-layer', focused && 'is-previewing')}>
                        {rich && sphere && near && (
                            <InfiniteMenu
                                items={items}
                                onItemClick={(_, index) => openFocusRef.current(index)}
                                onReady={handle => {
                                    menuRef.current = handle
                                    if (handle) syncMenuRef.current()
                                }}
                                onUnavailable={() => setSphere(false)}
                            />
                        )}
                    </div>

                    <div ref={discRef} aria-hidden className='seq-disc' />

                    <section ref={floodRef} aria-label='Manifesto' className='seq-flood tone-ember relative z-20'>
                        <div ref={ringFieldRef} aria-hidden className='mf-ring-field'>
                            <div ref={ringElRef} className='mf-ring' />
                            <div ref={ringSpinRef} className='mf-ring-spin'>
                                <div className='mf-ring-track'>
                                    <i ref={satRef} className='mf-sat' />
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
                    <div aria-hidden onClick={() => closeFocusRef.current()} className='orbit-backdrop fixed inset-0 z-[49]' />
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

            {rich === false && sphere && <TouchMenu items={items} onUnavailable={() => setSphere(false)} />}
            {rich !== null && !sphere && <StaticStrip openSource={openSource} />}
        </>
    )
}
