import type { FC, ReactNode } from 'react'
import type { OpenSourceProps, OrbitCard } from '@/types'
import type { FrameJob } from '@/lib/frame'
import type { FocusEvent as FocusAction, FocusState, HitCard } from '@/lib/physics'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight, ChevronRight, X } from 'lucide-react'

import { cn, joinNames } from '@/lib/utils'
import { addLoop, requestFrame } from '@/lib/frame'
import { useRangeObserver } from '@/lib/hooks'
import {
    clamp01,
    easeInOutCubic,
    easeOutCubic,
    isLowPowerDevice,
    pinProgress,
    prefersReducedMotion,
    richMotion
} from '@/lib/motion'
import {
    FLOOD_MASK,
    curveAt,
    fibonacciDirs,
    floodCollapse,
    floodProgress,
    floodRadius,
    floodRgb,
    focusReducer,
    hexToRgb,
    hitTestCards,
    initialFocusState,
    projectOrbitCard
} from '@/lib/physics'

import { ORBIT_CARDS, openSource as curatedOpenSource, projects } from '@/constants/folio'

interface Caption {
    title: string
    detail: string
    href?: string
    hrefLabel?: string
    source?: string
}

interface Box {
    left: number
    top: number
    width: number
    height: number
}

interface CardState {
    data: OrbitCard
    dir: [number, number, number]
    el: HTMLDivElement
    w: number
    h: number
    sx: number
    sy: number
    hover: number
    opacity: string
    zIndex: number
    pointer: boolean
}

// Scroll choreography, as fractions of the pinned wrapper's travel.
const ENTRY_DONE = 0.38
const TEXT_GROW_START = 0.15
const TEXT_GROW_MAX = 11
const TEXT_TILT = 24
const ENTRY_SCALE = 2.3
const BUMP_END = 0.2
const BUMP = 0.18
const SUCK_END = 0.74
const CARD_SHRINK_START = 0.22

// Orbit handling.
const FRICTION = 0.94
const AUTO_SPEED = 4
const DRAG_GAIN = 0.22
const CLICK_SLOP = 6
const HOVER_SCALE = 0.12
const MAGNET_PX = 14
const FOCUS_FILL = 0.62
const FOCUS_DIM = 0.45
const SLIDE_MS = 4200

const captionFor = (card: OrbitCard): Caption => {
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
    const repo = curatedOpenSource.find(item => item.id === card.ref)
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
        <span className='rise' style={{ transitionDelay: `${(index * 0.075).toFixed(3)}s` }}>{children}</span>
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

const StaticStrip: FC = (): ReactNode => (
    <section aria-label='Project screens' className='tone-ink py-16'>
        <ul data-lenis-prevent className='no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 sm:px-10'>
            {ORBIT_CARDS.filter(card => !card.id.endsWith('-m1')).slice(0, 14).map(card => {
                const caption = captionFor(card)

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
    const manifestRef = useRef<HTMLDivElement>(null)
    const ringFieldRef = useRef<HTMLDivElement>(null)
    const ringElRef = useRef<HTMLDivElement>(null)
    const ringSpinRef = useRef<HTMLDivElement>(null)
    const satRef = useRef<HTMLElement>(null)
    const curveRef = useRef<SVGPathElement>(null)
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
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            manifest.classList.add('is-risen')
            window.setTimeout(() => manifest.classList.add('is-struck'), 700)
            observer.disconnect()
        }, { rootMargin: '0px 0px -30% 0px' })
        observer.observe(manifest)

        return () => observer.disconnect()
    }, [])

    // The flood's top edge lands like jelly, driven by the shared frame scheduler.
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
        }, { rootMargin: '0px 0px -15% 0px' })
        observer.observe(path.ownerSVGElement ?? path)

        return () => {
            observer.disconnect()
            stop?.()
        }
    }, [])

    // The ring's satellite leans toward the cursor.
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
        }
    }, [])

    // Infinite spins cost style work every frame; rest them while the flood is out of view.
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

    // The pinned choreography: flood shrinks to a disc, the orbit opens, then the big bang.
    useEffect(() => {
        if (!rich) return
        const wrap = wrapRef.current
        const stage = stageRef.current
        const flood = floodRef.current
        const manifest = manifestRef.current
        const ringField = ringFieldRef.current
        const ringEl = ringElRef.current
        const ringSpin = ringSpinRef.current
        const layer = layerRef.current
        const world = worldRef.current
        const hint = hintRef.current
        if (!wrap || !stage || !flood || !manifest || !ringField || !ringEl || !ringSpin || !layer || !world || !hint) return

        const root = document.documentElement
        const rows = Array.from(manifest.querySelectorAll<HTMLElement>('[data-row]'))
        let rowOffsets = rows.map(() => 0)
        const measureRows = () => {
            if (!rows.length) return
            const boxes = rows.map(row => ({ top: row.offsetTop, bottom: row.offsetTop + row.offsetHeight }))
            const top = Math.min(...boxes.map(box => box.top))
            const bottom = Math.max(...boxes.map(box => box.bottom))
            const center = (top + bottom) / 2
            rowOffsets = boxes.map(box => (box.top + box.bottom) / 2 - center)
        }

        const count = ORBIT_CARDS.length
        const dirs = fibonacciDirs(count)
        let sphereTarget = 600
        let cardBase = 170
        let perspective = 1800
        let radius = 0
        let cardFactor = 1
        const cards: CardState[] = []
        const hits: HitCard[] = []

        const sizeCards = () => {
            sphereTarget = Math.max(380, Math.min(780, window.innerWidth * 0.42))
            perspective = sphereTarget * 3
            cardBase = Math.max(110, Math.min(200, window.innerWidth * 0.118))
        }
        const sizeCardEls = () => {
            cards.forEach(card => {
                const aspect = card.data.width / card.data.height
                card.w = cardBase * Math.sqrt(aspect)
                card.h = cardBase / Math.sqrt(aspect)
                card.el.style.width = `${card.w}px`
                card.el.style.height = `${card.h}px`
            })
        }
        const ensureCards = () => {
            if (cards.length) return
            ORBIT_CARDS.forEach((data, index) => {
                const el = document.createElement('div')
                el.className = 'orbit-card'
                const img = document.createElement('img')
                img.src = data.thumbSrc
                img.alt = ''
                img.loading = 'lazy'
                img.decoding = 'async'
                img.draggable = false
                el.style.opacity = '0'
                el.style.pointerEvents = 'none'
                el.append(img)
                world.append(el)
                cards.push({
                    data,
                    dir: dirs[index],
                    el,
                    w: 0,
                    h: 0,
                    sx: 0,
                    sy: 0,
                    hover: 0,
                    opacity: '0',
                    zIndex: -1,
                    pointer: false
                })
                hits.push({ cx: 0, cy: 0, w: 0, h: 0, z: 0, inFront: false })
            })
            sizeCardEls()
        }
        sizeCards()

        let focus: FocusState = initialFocusState
        let pending: { box: Box; from: Box | null } | null = null
        let placed: Box | null = null
        let overlayAnim: Animation | null = null
        let closeCancel: (() => void) | null = null
        let liveBox: Box | null = null

        const targetBox = (index: number): Box => {
            const card = cards[index]
            const aspect = card ? card.data.width / card.data.height : 1
            const vw = window.innerWidth
            const vh = window.innerHeight
            let h = vh * FOCUS_FILL
            let w = h * aspect
            if (w > vw * 0.8) {
                w = vw * 0.8
                h = w / aspect
            }

            return { left: (vw - w) / 2, top: (vh - h) / 2 - vh * 0.06, width: w, height: h }
        }
        const cardBox = (index: number): Box | null => {
            const hit = hits[index]
            if (!hit || !(hit.w > 0) || !(hit.h > 0)) return null

            return { left: hit.cx - hit.w / 2, top: hit.cy - hit.h / 2, width: hit.w, height: hit.h }
        }
        const dispatchFocus = (event: FocusAction) => {
            focus = focusReducer(focus, event)
            if (focus.phase === 'closed') setFocused(null)
        }
        const applyBox = (box: Box) => {
            const overlay = overlayRef.current
            if (!overlay) return
            overlay.style.left = `${box.left}px`
            overlay.style.top = `${box.top}px`
            overlay.style.width = `${box.width}px`
            overlay.style.height = `${box.height}px`
            placed = box
        }
        const placeOverlay = () => {
            const overlay = overlayRef.current
            if (!overlay || !pending) return
            const { box, from } = pending
            pending = null
            applyBox(box)
            overlayAnim?.cancel()
            overlayAnim = null
            const session = focus.session
            if (!from || from.width <= 0 || from.height <= 0 || box.width <= 0 || box.height <= 0 || prefersReducedMotion()) {
                dispatchFocus({ type: 'finish', session })

                return
            }
            const anim = overlay.animate([
                { transform: `translate(${from.left - box.left}px, ${from.top - box.top}px) scale(${from.width / box.width}, ${from.height / box.height})` },
                { transform: 'none' }
            ], { duration: 750, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
            overlayAnim = anim
            anim.onfinish = () => {
                if (overlayAnim !== anim) return
                overlayAnim = null
                if (focus.phase === 'closing') return
                dispatchFocus({ type: 'finish', session })
            }
        }
        const openFocus = (index: number) => {
            ensureCards()
            const card = cards[index]
            if (!card) return
            closeCancel?.()
            closeCancel = null
            overlayAnim?.cancel()
            overlayAnim = null
            dispatchFocus({ type: 'open', index })
            setFocused(card.data)
            pending = { box: targetBox(index), from: cardBox(index) }
            placeOverlay()
        }
        const startClose = (index: number, from: Box | null, session: number) => {
            overlayAnim?.cancel()
            overlayAnim = null
            const target = cardBox(index)
            const base = placed ?? targetBox(index)
            const overlay = overlayRef.current
            if (!overlay || !target || !from || target.width <= 0 || target.height <= 0 || from.width <= 0 || from.height <= 0 || base.width <= 0 || base.height <= 0 || prefersReducedMotion()) {
                dispatchFocus({ type: 'finish', session })

                return
            }
            const anim = overlay.animate([
                {
                    transform: `translate(${from.left - base.left}px, ${from.top - base.top}px) scale(${from.width / base.width}, ${from.height / base.height})`,
                    opacity: 1
                },
                {
                    transform: `translate(${target.left - base.left}px, ${target.top - base.top}px) scale(${target.width / base.width}, ${target.height / base.height})`,
                    opacity: 0.6
                }
            ], { duration: 520, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' })
            overlayAnim = anim
            anim.onfinish = () => {
                if (overlayAnim !== anim) return
                overlayAnim = null
                dispatchFocus({ type: 'finish', session })
            }
        }
        const closeFocus = () => {
            const index = focus.index
            if (index === null || focus.phase === 'closing') return
            const session = focus.session
            const base = placed
            pending = null
            dispatchFocus({ type: 'close' })
            closeCancel?.()
            closeCancel = null
            if (overlayAnim && overlayRef.current) {
                // The open animation is mid-flight: capture its live rect in the next read phase.
                closeCancel = requestFrame({
                    read: () => {
                        const overlay = overlayRef.current
                        if (!overlay) {
                            liveBox = null

                            return
                        }
                        const r = overlay.getBoundingClientRect()
                        liveBox = { left: r.left, top: r.top, width: r.width, height: r.height }
                    },
                    write: () => {
                        closeCancel = null
                        if (focus.phase !== 'closing' || focus.session !== session) return
                        startClose(index, liveBox, session)
                    }
                })

                return
            }
            startClose(index, base, session)
        }
        const repositionFocus = () => {
            if (focus.index === null || focus.phase === 'closing') return
            const box = targetBox(focus.index)
            if (pending) {
                pending = { box, from: null }

                return
            }
            const overlay = overlayRef.current
            if (!overlay) return
            closeCancel?.()
            closeCancel = null
            overlayAnim?.cancel()
            overlayAnim = null
            applyBox(box)
            dispatchFocus({ type: 'finish', session: focus.session })
        }
        openFocusRef.current = openFocus
        closeFocusRef.current = closeFocus
        placeFocusRef.current = placeOverlay

        let raw = 0
        let active = false
        let interactive = false
        let rotY = 0
        let rotX = 12
        let velY = 0
        let velX = 0
        let dragging = false
        let lastX = 0
        let lastY = 0
        let moved = 0
        let pointerX = -1
        let pointerY = -1
        let inside = false
        let spinDamp = 1
        let focusAmt = 0
        let hovered: number | null = null
        let rect: DOMRect | null = null
        let accentRgb: [number, number, number] = [255, 91, 46]
        let accentDirty = true
        let wasFar = false
        let wasClosed = false
        let lastBg = ''
        let lastClip = ''
        let lastHint = ''
        let lastStageOp = ''
        let lastStageVis = ''
        let cardsCollapsed = false
        let rowsDirty = true
        let preserveFocus = false
        let stopOrbit: (() => void) | null = null
        let lastFrame = 0

        const setCursor = (value: string) => {
            if (document.body.dataset.cursor !== value) document.body.dataset.cursor = value
        }
        const refreshAccent = () => {
            accentRgb = hexToRgb(root.style.getPropertyValue('--ember') || getComputedStyle(root).getPropertyValue('--ember'))
        }

        const writeFlood = (keepFocus = false) => {
            if (!rect) return
            const vw = window.innerWidth
            const vh = window.innerHeight
            const progress = floodProgress(raw)
            const col = floodCollapse(raw)
            const closed = progress >= 1
            const maxR = Math.hypot(vw, vh) / 2 * 1.05
            const r = floodRadius(progress, col, maxR)
            const color = col > 0 ? `rgb(${floodRgb(col, accentRgb).join(',')})` : ''
            if (color !== lastBg) {
                lastBg = color
                flood.style.backgroundColor = color
            }
            flood.classList.toggle('is-collapsing', col > 0)
            flood.classList.toggle('is-closed', closed)
            const clip = `circle(${r.toFixed(1)}px at 50% 50%)`
            if (clip !== lastClip) {
                lastClip = clip
                flood.style.clipPath = clip
            }

            // Once closed, the manifesto and ring are hidden and parked: write them on entry only.
            if (!closed || !wasClosed) {
                const grow = clamp01((progress - TEXT_GROW_START) / (1 - TEXT_GROW_START))
                const eased = grow * grow * grow
                const scale = 1 + eased * TEXT_GROW_MAX
                const fade = 1 - clamp01((progress - 0.94) / 0.06)
                const center = (rows.length - 1) / 2
                rows.forEach((row, i) => {
                    const d = center ? (i - center) / center : 0
                    row.style.transform = `translateY(${((rowOffsets[i] ?? 0) * (scale - 1)).toFixed(1)}px) scale(${scale.toFixed(3)}) rotateX(${(d * TEXT_TILT * eased).toFixed(2)}deg)`
                    row.style.opacity = fade.toFixed(3)
                })

                const ringT = clamp01((vh - rect.top) / (vh + FLOOD_MASK.start * (rect.height - vh)))
                const ringE = easeOutCubic(ringT)
                const grown = 0.62 + 0.38 * ringE
                ringField.style.transform = `translateY(${((1 - ringE) * -0.24 * vh).toFixed(1)}px)`
                ringEl.style.transform = `scale(${(Math.pow(clamp01(1 - progress / 0.5), 1.3) * grown).toFixed(4)})`
                ringSpin.style.transform = `scale(${(Math.pow(clamp01(1 - Math.max(0, progress - 0.1) / 0.5), 1.3) * grown).toFixed(4)})`
            }
            wasClosed = closed

            const hintIn = clamp01((progress - 0.9) / 0.1)
            const hintOut = 1 - clamp01((col - 0.18) / 0.12)
            const hintOpacity = (hintIn * hintOut).toFixed(3)
            if (hintOpacity !== lastHint) {
                lastHint = hintOpacity
                hint.style.opacity = hintOpacity
            }
            interactive = hintIn * hintOut > 0.5
            if (!interactive && !keepFocus) closeFocus()

            // After the explosion the stage hands off to the bone constellation beneath.
            const stageOpacity = (1 - clamp01((col - 0.95) / 0.05)).toFixed(3)
            if (stageOpacity !== lastStageOp) {
                lastStageOp = stageOpacity
                stage.style.opacity = stageOpacity
            }
            // Subpixel scroll can stop just short of 1; an all but invisible stage must not swallow clicks.
            const stageVis = Number(stageOpacity) < 0.02 ? 'hidden' : ''
            if (stageVis !== lastStageVis) {
                lastStageVis = stageVis
                stage.style.visibility = stageVis
            }
            const headerCovered = r > Math.hypot(vw / 2, vh / 2 - 40)
            const tone = col > FLOOD_MASK.explodeStart && headerCovered ? 'bone' : headerCovered && col === 0 ? 'ember' : 'ink'
            if (stage.dataset.tone !== tone) stage.dataset.tone = tone
            flood.classList.toggle('tone-ember', col === 0)

            if (raw > 0.01 && col < 1) ensureCards()

            const shouldRun = rect.top < 80 && rect.bottom > -200 && col < 1
            if (shouldRun !== active) {
                active = shouldRun
                layer.classList.toggle('is-active', active)
                layer.style.visibility = active ? 'visible' : 'hidden'
                if (active) {
                    ensureCards()
                    if (!stopOrbit) {
                        lastFrame = 0
                        stopOrbit = addLoop(orbitJob)
                    }
                } else if (stopOrbit) {
                    stopOrbit()
                    stopOrbit = null
                }
            }
        }

        const orbitRead = () => {
            hovered = inside && interactive && !dragging && focus.index === null && pointerX >= 0 && pointerY >= 0
                ? hitTestCards(hits, pointerX, pointerY)
                : null
        }

        const tick = () => {
            const now = performance.now()
            const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 1 / 60
            lastFrame = now

            const entry = easeOutCubic(clamp01(raw / ENTRY_DONE))
            const col = floodCollapse(raw)
            let sphereFactor = 1
            cardFactor = 1
            if (col > 0) {
                if (col < BUMP_END) {
                    sphereFactor = 1 + BUMP * Math.sin((col / BUMP_END) * Math.PI / 2)
                } else {
                    const u = clamp01((col - BUMP_END) / (SUCK_END - BUMP_END))
                    sphereFactor = (1 + BUMP) * Math.pow(1 - u, 3)
                }
                cardFactor = Math.pow(1 - clamp01((col - CARD_SHRINK_START) / (SUCK_END - CARD_SHRINK_START)), 1.8)
            }
            const collapsed = sphereFactor <= 0
            if (collapsed !== cardsCollapsed) {
                cardsCollapsed = collapsed
                layer.style.visibility = collapsed || !active ? 'hidden' : 'visible'
            }

            if (!collapsed) {
                radius = sphereTarget * (ENTRY_SCALE - (ENTRY_SCALE - 1) * entry) * sphereFactor
                const engaged = focus.index !== null && focus.phase !== 'closing'
                focusAmt = clamp01(focusAmt + (engaged ? 1 : -1) * dt * 1.7)
                spinDamp += ((engaged || focusAmt > 0.02 ? 0 : 1) - spinDamp) * Math.min(1, dt * 2.4)
                if (!dragging) {
                    if (Math.abs(velY) > 0.02 || Math.abs(velX) > 0.02) {
                        rotY += velY * spinDamp
                        rotX += velX * spinDamp
                        const f = Math.pow(FRICTION, dt * 60)
                        velY *= f
                        velX *= f
                    } else {
                        velY = 0
                        velX = 0
                        rotY += dt * AUTO_SPEED * spinDamp
                    }
                }
                rotX = Math.max(-40, Math.min(50, rotX))

                const vw = window.innerWidth
                const vh = window.innerHeight
                const dim = 1 - (1 - FOCUS_DIM) * easeInOutCubic(focusAmt)
                cards.forEach((card, i) => {
                    const p = projectOrbitCard(card.dir, radius, rotX, rotY, perspective, vw, vh)
                    card.sx = p.sx
                    card.sy = p.sy
                    card.hover += ((hovered === i ? 1 : 0) - card.hover) * Math.min(1, dt * 9)

                    let magX = 0
                    let magY = 0
                    if (card.hover > 0.01) {
                        const dist = Math.hypot(pointerX - card.sx, pointerY - card.sy) || 1
                        magX = (pointerX - card.sx) / dist * MAGNET_PX * card.hover
                        magY = (pointerY - card.sy) / dist * MAGNET_PX * card.hover
                    }
                    const hidden = focus.index === i && engaged
                    const visibleScale = p.scale * (1 + HOVER_SCALE * card.hover) * cardFactor
                    const scale = visibleScale * (hidden ? 0.001 : 1)
                    card.el.style.transform = `translate(${(card.sx - card.w / 2 + magX).toFixed(1)}px, ${(card.sy - card.h / 2 + magY).toFixed(1)}px) scale(${scale.toFixed(3)})`

                    const opacity = ((0.26 + 0.74 * p.depth) * dim).toFixed(2)
                    if (opacity !== card.opacity) {
                        card.opacity = opacity
                        card.el.style.opacity = opacity
                    }
                    const zIndex = (p.inFront ? 21 : 0) + Math.round(p.depth * 10)
                    if (zIndex !== card.zIndex) {
                        card.zIndex = zIndex
                        card.el.style.zIndex = String(zIndex)
                    }
                    if (p.inFront !== card.pointer) {
                        card.pointer = p.inFront
                        card.el.style.pointerEvents = p.inFront ? 'auto' : 'none'
                    }
                    const hit = hits[i]
                    hit.cx = card.sx + magX
                    hit.cy = card.sy + magY
                    hit.w = card.w * visibleScale
                    hit.h = card.h * visibleScale
                    hit.z = zIndex
                    hit.inFront = p.inFront && !hidden
                })
            }

            if (inside && interactive) {
                const drag = dragging ? (velY < -0.05 ? 'orbit-left' : velY > 0.05 ? 'orbit-right' : 'orbit') : 'orbit'
                setCursor(hovered !== null ? 'orbit-card' : drag)
            }
        }
        const orbitJob: FrameJob = { read: orbitRead, write: tick }

        const floodJob: FrameJob = {
            read: () => {
                rect = wrap.getBoundingClientRect()
                raw = pinProgress(wrap, rect)
                if (rowsDirty) {
                    measureRows()
                    rowsDirty = false
                }
                if (accentDirty) {
                    refreshAccent()
                    accentDirty = false
                }
            },
            write: () => {
                if (!rect) return
                // Far from the viewport nothing here is visible: settle once, then skip.
                const far = rect.bottom < -window.innerHeight || rect.top > window.innerHeight * 2
                if (far && wasFar) return
                wasFar = far
                const preserve = preserveFocus
                preserveFocus = false
                writeFlood(preserve)
            }
        }
        floodJobRef.current = floodJob
        let floodCancel: (() => void) | null = null
        const updateFlood = (preserve = false) => {
            if (preserve) preserveFocus = true
            floodCancel?.()
            floodCancel = requestFrame(floodJob)
        }

        const resizeJob: FrameJob = {
            read: () => {
                rect = wrap.getBoundingClientRect()
                raw = pinProgress(wrap, rect)
                measureRows()
            },
            write: () => {
                wasFar = false
                wasClosed = false
                sizeCards()
                sizeCardEls()
                repositionFocus()
                writeFlood(focus.index !== null)
            }
        }
        let resizeCancel: (() => void) | null = null
        const onResize = () => {
            resizeCancel?.()
            resizeCancel = requestFrame(resizeJob)
        }

        const onDown = (event: PointerEvent) => {
            if (!interactive || event.button !== 0) return
            if ((event.target as Element | null)?.closest('a,button')) return
            dragging = true
            moved = 0
            lastX = event.clientX
            lastY = event.clientY
            velX = 0
            velY = 0
            stage.setPointerCapture(event.pointerId)
        }
        const onMove = (event: PointerEvent) => {
            pointerX = event.clientX
            pointerY = event.clientY
            inside = true
            if (!dragging) return
            const dx = event.clientX - lastX
            const dy = event.clientY - lastY
            lastX = event.clientX
            lastY = event.clientY
            moved += Math.abs(dx) + Math.abs(dy)
            if (focus.index !== null) return
            rotY += dx * DRAG_GAIN
            rotX -= dy * DRAG_GAIN
            velY = dx * DRAG_GAIN
            velX = -dy * DRAG_GAIN
        }
        const onUp = (event: PointerEvent) => {
            if (!dragging) return
            dragging = false
            if (moved > CLICK_SLOP) return
            if (focus.index !== null) {
                closeFocus()

                return
            }
            const index = hitTestCards(hits, event.clientX, event.clientY)
            if (index !== null) openFocus(index)
        }
        const onEnter = () => {
            inside = true
        }
        const onLeave = () => {
            inside = false
            dragging = false
            hovered = null
            pointerX = -1
            pointerY = -1
            setCursor('')
        }
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                closeFocus()

                return
            }
            if (focus.index === null) return
            const total = slideCountRef.current
            if (total < 1) return
            if (event.key === 'ArrowRight') {
                event.preventDefault()
                setSlide(index => (index + 1) % total)
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault()
                setSlide(index => (index - 1 + total) % total)
            }
        }
        const onAccent = () => {
            accentDirty = true
            updateFlood(true)
        }

        stage.addEventListener('pointerdown', onDown)
        stage.addEventListener('pointermove', onMove)
        stage.addEventListener('pointerup', onUp)
        stage.addEventListener('pointercancel', onLeave)
        stage.addEventListener('pointerenter', onEnter)
        stage.addEventListener('pointerleave', onLeave)
        window.addEventListener('resize', onResize)
        window.addEventListener('keydown', onKey)
        document.addEventListener('click', onAccent)
        updateFlood()

        return () => {
            stopOrbit?.()
            floodCancel?.()
            resizeCancel?.()
            closeCancel?.()
            overlayAnim?.cancel()
            floodJobRef.current = {}
            stage.removeEventListener('pointerdown', onDown)
            stage.removeEventListener('pointermove', onMove)
            stage.removeEventListener('pointerup', onUp)
            stage.removeEventListener('pointercancel', onLeave)
            stage.removeEventListener('pointerenter', onEnter)
            stage.removeEventListener('pointerleave', onLeave)
            window.removeEventListener('resize', onResize)
            window.removeEventListener('keydown', onKey)
            document.removeEventListener('click', onAccent)
            layer.classList.remove('is-active')
            world.replaceChildren()
            cards.length = 0
            hits.length = 0
            setCursor('')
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
    const caption = current ? captionFor(current) : null

    return (
        <>
            <div ref={wrapRef} id='manifest' className={cn('seq relative', rich && 'is-rich')}>
                <svg aria-hidden viewBox='0 0 1000 160' preserveAspectRatio='none' className='seq-curve relative z-[3] -mt-px block h-[12vh] w-full overflow-visible'>
                    <path ref={curveRef} className='fill-[var(--ember)]' />
                </svg>

                <div ref={stageRef} data-tone='ember' className='seq-stage relative'>
                    <div ref={layerRef} aria-hidden className='orbit-layer'>
                        <div ref={worldRef} className='orbit-world' />
                    </div>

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

            {rich === false && <StaticStrip />}
        </>
    )
}
