import type { FC, ReactNode, Ref } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { OrreryBodyState, StageExcludeBox } from '@/lib/physics'
import type { OpenSourceProps } from '@/types'

import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight } from 'lucide-react'

import { cn, formatStars } from '@/lib/utils'
import { addLoop, requestFrame } from '@/lib/frame'
import { useRangeObserver } from '@/lib/hooks'
import {
    clamp01,
    finePointer,
    isLowPowerDevice,
    normAngle,
    prefersReducedMotion,
    richMotion,
    smoothstep
} from '@/lib/motion'
import {
    ballisticCapturePoint,
    centerReducer,
    hexToRgb,
    keplerShear,
    stageTargetAngle,
    stepOrreryBody
} from '@/lib/physics'
import { pickFeatured } from '@/lib/featured'
import { FEATURED_PULL_REQUESTS } from '@/constants/client'
import { REPO_MARKS } from '@/components/landing/repo-marks'
import { PullRequestSheet } from '@/components/landing/pull-request-sheet'

type Variant = 'accent' | 'ink' | 'ring'

interface OrbitNode {
    radius: number
    duration: number
    restAngle: number
    size: number
    variant: Variant
    labelled?: boolean
    moon?: number
}

interface Shockwave {
    startR: number
    maxR: number
    strength: number
    born: number
    dur: number
}

// The featured pull requests fill these tracks in order, then the most-starred repository left; the inner four are permanently named.
const NODES: OrbitNode[] = [
    { radius: 130, duration: 12, restAngle: -42, size: 25, variant: 'accent', labelled: true },
    { radius: 195, duration: 21.6, restAngle: 155, size: 20, variant: 'ink', labelled: true, moon: 18 },
    { radius: 285, duration: 24, restAngle: -128, size: 18, variant: 'accent', labelled: true },
    { radius: 355, duration: 27, restAngle: 128, size: 26, variant: 'ring', labelled: true },
    { radius: 425, duration: 36, restAngle: -12, size: 19, variant: 'ring' },
    { radius: 480, duration: 54, restAngle: -86, size: 25, variant: 'ink', moon: 14.4 },
    { radius: 540, duration: 72, restAngle: 156, size: 26, variant: 'ring', moon: 43.2 }
]

const RINGS = [130, 195, 285, 355, 425, 480, 540]
const CASES_LIMIT = 18
const LINK_REACH = 0.5
const LINK_STRENGTH = 0.44
const CLICK_SLOP = 6
const SPIN_FRICTION = 0.955

const Dot: FC<{ dotRef?: Ref<HTMLSpanElement> }> = ({ dotRef }): ReactNode => (
    <span ref={dotRef} aria-hidden className='cn-dot ml-[0.06em] inline-block size-[0.3em] rounded-full bg-ember' />
)

export const Constellation: FC<OpenSourceProps> = ({ openSource }): ReactNode => {
    const { contributions, period, prCount, repoCount, stars } = openSource
    const featured = pickFeatured(contributions, FEATURED_PULL_REQUESTS)
    const featuredIds = new Set(featured.map(({ repo }) => repo.id))
    const bodies = [
        ...featured,
        ...contributions.filter(repo => !featuredIds.has(repo.id)).map(repo => ({ repo, pr: repo.prs[0] }))
    ].slice(0, NODES.length)
    const cases = contributions.slice(0, CASES_LIMIT).map(repo => `${repo.project} · `).join('')

    const [activeId, setActiveId] = useState<string | null>(null)
    const [sheetOpen, setSheetOpen] = useState(false)
    const [sheetRepoId, setSheetRepoId] = useState<string | null>(null)
    const [centerOpen, dispatchCenter] = useReducer(centerReducer, false)

    const sectionRef = useRef<HTMLElement>(null)
    const stickyRef = useRef<HTMLDivElement>(null)
    const anchorRef = useRef<HTMLDivElement>(null)
    const fieldRef = useRef<HTMLDivElement>(null)
    const wheelRef = useRef<HTMLDivElement>(null)
    const plexusRef = useRef<HTMLCanvasElement>(null)
    const casesRef = useRef<HTMLCanvasElement>(null)
    const guestTrackRef = useRef<HTMLDivElement>(null)
    const guestRef = useRef<HTMLDivElement>(null)
    const centerRef = useRef<HTMLDivElement>(null)
    const titleRef = useRef<HTMLHeadingElement>(null)
    const titleDotRef = useRef<HTMLSpanElement>(null)
    const prCountRef = useRef<HTMLSpanElement>(null)
    const starCountRef = useRef<HTMLSpanElement>(null)
    const hudTextRef = useRef<HTMLSpanElement>(null)
    const trackRefs = useRef<(HTMLDivElement | null)[]>([])
    const counterRefs = useRef<(HTMLDivElement | null)[]>([])
    const moonTrackRefs = useRef<(HTMLDivElement | null)[]>([])
    const rowRefs = useRef<(HTMLLIElement | null)[]>([])

    const activeIdRef = useRef<string | null>(null)
    const lockSourceRef = useRef<'none' | 'direct' | 'row'>('none')
    const bornRef = useRef({ top: 0, rich: false, viewport: 0, born: false, inView: false })
    const flyJobRef = useRef<FrameJob>({})
    const fieldRefreshRef = useRef(new Set<() => void>())
    const spawnWaveRef = useRef<(startR?: number, strength?: number, dur?: number) => void>(() => {})
    const wakePhysicsRef = useRef<() => void>(() => {})
    const bodiesMetaRef = useRef(bodies)
    bodiesMetaRef.current = bodies

    const selectTarget = useCallback((id: string | null, source: 'none' | 'direct' | 'row') => {
        activeIdRef.current = id
        lockSourceRef.current = id ? source : 'none'
        setActiveId(id)
        wakePhysicsRef.current()
    }, [])

    const openArchive = useCallback((repoId: string | null = null) => {
        setSheetRepoId(repoId)
        setSheetOpen(true)
    }, [])

    // Headline tabular count-up on first birth under rich motion.
    const countedRef = useRef(false)
    const triggerCountUp = useCallback(() => {
        if (countedRef.current || prefersReducedMotion() || isLowPowerDevice()) return
        countedRef.current = true
        const prEl = prCountRef.current
        const starEl = starCountRef.current
        if (!prEl || !starEl) return

        const starMatch = stars.match(/^([\d.]+)(.*)$/)
        const starTarget = starMatch ? Number(starMatch[1]) : 0
        const starSuffix = starMatch ? starMatch[2] : ''
        const starDecimals = starMatch && starMatch[1].includes('.') ? starMatch[1].split('.')[1].length : 0
        const start = performance.now()
        const DURATION = 920
        let progress = 0
        let stop: (() => void) | null = null

        const job: FrameJob = {
            read: () => {
                progress = clamp01((performance.now() - start) / DURATION)
            },
            write: () => {
                const e = 1 - Math.pow(1 - progress, 4)
                prEl.textContent = String(Math.round(prCount * e))
                if (starTarget > 0) {
                    const current = starDecimals > 0
                        ? (starTarget * e).toFixed(starDecimals)
                        : String(Math.round(starTarget * e))
                    starEl.textContent = `${current}${starSuffix}`
                }
                if (progress >= 1) {
                    prEl.textContent = String(prCount)
                    starEl.textContent = stars
                    stop?.()
                    stop = null
                }
            }
        }
        stop = addLoop(job)
    }, [prCount, stars])

    // Orbits run on desktop once born and on mobile while visible (always paused off-screen or in low-power).
    useEffect(() => {
        const section = sectionRef.current
        const field = fieldRef.current
        if (!section || !field) return
        const isRich = richMotion()
        const staticMode = prefersReducedMotion() || isLowPowerDevice()
        bornRef.current.rich = isRich
        field.classList.toggle('is-physics', isRich && !staticMode)

        if (!isRich) {
            bornRef.current.born = true
            section.classList.add('is-born')
            field.classList.add('is-born')
            if (staticMode) {
                field.classList.add('is-paused')

                return
            }
            const visibility = new IntersectionObserver(([entry]) => {
                bornRef.current.inView = entry.isIntersecting
                field.classList.toggle('is-paused', !entry.isIntersecting)
            })
            visibility.observe(section)

            return () => visibility.disconnect()
        }

        const syncPause = () => {
            const run = bornRef.current.inView && bornRef.current.born
            field.classList.toggle('is-paused', !run)
            if (run) wakePhysicsRef.current()
        }

        const visibility = new IntersectionObserver(([entry]) => {
            bornRef.current.inView = entry.isIntersecting
            syncPause()
        })
        visibility.observe(section)

        return () => visibility.disconnect()
    }, [])

    const bornJob: FrameJob = {
        read: () => {
            if (!bornRef.current.rich) return
            bornRef.current.top = sectionRef.current?.getBoundingClientRect().top ?? 0
            bornRef.current.viewport = window.innerHeight
        },
        write: () => {
            const section = sectionRef.current
            const field = fieldRef.current
            if (!section || !field || !bornRef.current.rich) return
            const { top, viewport } = bornRef.current
            const born = top < viewport * 0.05 && window.scrollY > 100
            if (born === bornRef.current.born) return
            bornRef.current.born = born
            section.classList.toggle('is-born', born)
            field.classList.toggle('is-born', born)
            field.classList.toggle('is-paused', !(born && bornRef.current.inView))
            if (born) {
                triggerCountUp()
                spawnWaveRef.current(0, 11, 1150)
            }
            for (const refresh of fieldRefreshRef.current) refresh()
            wakePhysicsRef.current()
            requestFrame(flyJobRef.current)
        }
    }
    useRangeObserver(sectionRef, bornJob, '60% 0px')
    useRangeObserver(sectionRef, flyJobRef.current, '60% 0px')

    // Mobile touch-spin astrolabe: zero JS cost at idle, 60fps rotational inertia when swiped horizontally.
    useEffect(() => {
        const sticky = stickyRef.current
        const anchor = anchorRef.current
        const wheel = wheelRef.current
        if (!sticky || !anchor || !wheel || richMotion() || prefersReducedMotion() || isLowPowerDevice()) return

        let wheelDeg = 0
        let velDeg = 0
        let dragging = false
        let captured = false
        let downX = 0
        let downY = 0
        let prevAngle = 0
        let moved = 0
        let cx = 0
        let cy = 0
        let lastAt = 0
        let stop: (() => void) | null = null

        const applyWheel = () => {
            const rot = `${wheelDeg.toFixed(2)}deg`
            const inv = `${(-wheelDeg).toFixed(2)}deg`
            wheel.style.rotate = rot
            for (const counter of counterRefs.current) {
                if (counter) counter.style.rotate = inv
            }
        }

        const inertiaJob: FrameJob = {
            write: () => {
                const now = performance.now()
                const dt = lastAt ? Math.min(0.05, (now - lastAt) / 1000) : 1 / 60
                lastAt = now
                if (!dragging) {
                    wheelDeg = (wheelDeg + velDeg * dt) % 360
                    velDeg *= Math.pow(SPIN_FRICTION, dt * 60)
                    applyWheel()
                    if (Math.abs(velDeg) < 2) {
                        velDeg = 0
                        stop?.()
                        stop = null
                        lastAt = 0
                    }
                }
            }
        }

        const wake = () => {
            if (!stop) {
                lastAt = 0
                stop = addLoop(inertiaJob)
            }
        }

        const onDown = (event: PointerEvent) => {
            if ((event.target as Element | null)?.closest('.cn-center,a')) return
            const r = anchor.getBoundingClientRect()
            cx = r.left
            cy = r.top
            downX = event.clientX
            downY = event.clientY
            moved = 0
            dragging = true
            captured = false
            velDeg = 0
            prevAngle = Math.atan2(event.clientY - cy, event.clientX - cx)
        }
        const onMove = (event: PointerEvent) => {
            if (!dragging) return
            const dx = event.clientX - downX
            const dy = event.clientY - downY
            moved = Math.hypot(dx, dy)
            if (!captured) {
                if (moved <= CLICK_SLOP) return
                // Yield vertical thumb scroll cleanly to the browser compositor.
                if (Math.abs(dy) > Math.abs(dx) * 1.25) {
                    dragging = false
                    return
                }
                captured = true
                try {
                    sticky.setPointerCapture(event.pointerId)
                } catch {}
            }
            const nextAngle = Math.atan2(event.clientY - cy, event.clientX - cx)
            const deltaDeg = normAngle(nextAngle - prevAngle) * (180 / Math.PI)
            prevAngle = nextAngle
            wheelDeg = (wheelDeg + deltaDeg) % 360
            velDeg = Math.max(-540, Math.min(540, deltaDeg * 42))
            applyWheel()
        }
        const onUp = () => {
            if (!dragging) return
            dragging = false
            if (captured && Math.abs(velDeg) >= 2) wake()
            captured = false
        }

        sticky.addEventListener('pointerdown', onDown, { passive: true })
        sticky.addEventListener('pointermove', onMove, { passive: true })
        sticky.addEventListener('pointerup', onUp)
        sticky.addEventListener('pointercancel', onUp)

        return () => {
            stop?.()
            sticky.removeEventListener('pointerdown', onDown)
            sticky.removeEventListener('pointermove', onMove)
            sticky.removeEventListener('pointerup', onUp)
            sticky.removeEventListener('pointercancel', onUp)
        }
    }, [])

    // Desktop Orrery engine: Keplerian spin shear, target lock slew, cursor gravity, comet wakes, and telemetry tethers.
    useEffect(() => {
        const sticky = stickyRef.current
        const anchor = anchorRef.current
        const field = fieldRef.current
        const canvas = plexusRef.current
        const casesCanvas = casesRef.current
        const section = sectionRef.current
        if (!sticky || !anchor || !field || !canvas || !section || !richMotion()) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const root = document.documentElement
        const orrery: OrreryBodyState[] = NODES.map(node => ({
            radius: node.radius,
            duration: node.duration,
            angle: normAngle((node.restAngle * Math.PI) / 180),
            omega: (Math.PI * 2) / node.duration,
            pullX: 0,
            pullY: 0,
            waveOffset: 0,
            moonDuration: node.moon ?? 0,
            moonAngle: normAngle((-135 * Math.PI) / 180),
            x: 0,
            y: 0
        }))
        let guestAngle = 0
        let casesAngle = 0
        let spinVel = 0

        let inkRgb: [number, number, number] = [14, 14, 13]
        let emberRgb: [number, number, number] = [255, 91, 46]
        let colorDirty = true

        let pointer: { x: number; y: number } | null = null
        let pointerDirty = false
        let dragging = false
        let dragCaptured = false
        let suppressClick = false
        let downX = 0
        let downY = 0
        let prevDragTheta = 0
        let lastDragMoveAt = 0

        const waves: Shockwave[] = []
        let boxLeft = 0
        let boxTop = 0
        let boxWidth = 0
        let boxHeight = 0
        let cx = 0
        let cy = 0
        let fieldLocalWidth = 640
        let fieldScreenHeight = 640
        let reach = 320
        let veilX = 900
        let titleExclude: StageExcludeBox | null = null
        let rowAnchors: ({ x: number; y: number } | null)[] = []
        let resize = false
        let last = 0
        let stop: (() => void) | null = null
        let layoutDirty = true
        let scaling = false
        let lastHud = ''

        const setCursor = (value: string) => {
            if (document.body.dataset.cursor !== value) document.body.dataset.cursor = value
        }

        const spawnWave = (startR = 0, strength = 9, dur = 950) => {
            if (waves.length >= 4) waves.shift()
            waves.push({
                startR,
                maxR: Math.max(360, fieldScreenHeight * 0.92),
                strength,
                born: performance.now(),
                dur
            })
            wake()
        }
        spawnWaveRef.current = spawnWave

        const setHud = (next: string) => {
            if (next === lastHud || !hudTextRef.current) return
            lastHud = next
            hudTextRef.current.textContent = next
        }

        const onPointerMove = (event: PointerEvent) => {
            pointer = { x: event.clientX, y: event.clientY }
            pointerDirty = true
            wake()
        }
        const onPointerLeave = () => {
            pointer = null
            pointerDirty = true
            if (!dragging) setCursor('')
        }
        if (finePointer()) {
            section.addEventListener('pointermove', onPointerMove, { passive: true })
            section.addEventListener('pointerleave', onPointerLeave)
        }

        const onDown = (event: PointerEvent) => {
            if (event.button !== 0) return
            if ((event.target as Element | null)?.closest('.cn-center,a,dialog,[data-gravity-well]')) return
            downX = event.clientX
            downY = event.clientY
            dragging = true
            dragCaptured = false
            suppressClick = false
            const screenCx = boxLeft + cx
            const screenCy = boxTop + cy
            prevDragTheta = Math.atan2(event.clientY - screenCy, event.clientX - screenCx)
            lastDragMoveAt = performance.now()
            wake()
        }
        const onDragMove = (event: PointerEvent) => {
            if (!dragging) return
            const moved = Math.hypot(event.clientX - downX, event.clientY - downY)
            if (!dragCaptured) {
                if (moved <= CLICK_SLOP) return
                dragCaptured = true
                suppressClick = true
                spinVel = 0
                section.classList.add('select-none')
                try {
                    section.setPointerCapture(event.pointerId)
                } catch {}
            }
            const now = performance.now()
            const dtMove = Math.max(0.008, Math.min(0.08, (now - lastDragMoveAt) / 1000))
            lastDragMoveAt = now
            const screenCx = boxLeft + cx
            const screenCy = boxTop + cy
            const nextTheta = Math.atan2(event.clientY - screenCy, event.clientX - screenCx)
            const dTheta = normAngle(nextTheta - prevDragTheta)
            prevDragTheta = nextTheta
            for (let i = 0; i < orrery.length; i++) {
                orrery[i].angle = normAngle(orrery[i].angle + dTheta * keplerShear(orrery[i].radius))
            }
            guestAngle = normAngle(guestAngle + dTheta)
            casesAngle = normAngle(casesAngle + dTheta * 0.85)
            const instVel = Math.max(-14, Math.min(14, dTheta / dtMove))
            spinVel = spinVel * 0.35 + instVel * 0.65
            setCursor(spinVel < -0.15 ? 'orbit-left' : spinVel > 0.15 ? 'orbit-right' : 'orbit')
            pointerDirty = true
            wake()
        }
        const onDragEnd = () => {
            if (!dragging) return
            dragging = false
            section.classList.remove('select-none')
            if (dragCaptured) {
                dragCaptured = false
                setCursor('')
                window.setTimeout(() => {
                    suppressClick = false
                }, 0)
            }
        }
        const onCaptureClick = (event: MouseEvent) => {
            if (!suppressClick) return
            event.preventDefault()
            event.stopPropagation()
            suppressClick = false
        }

        section.addEventListener('pointerdown', onDown)
        section.addEventListener('pointermove', onDragMove)
        section.addEventListener('pointerup', onDragEnd)
        section.addEventListener('pointercancel', onDragEnd)
        window.addEventListener('click', onCaptureClick, true)

        // Scroll velocity imparts a subtle physical torque to the constellation.
        let lastScrollY = window.scrollY
        const onLayout = () => {
            const nextY = window.scrollY
            const dy = nextY - lastScrollY
            lastScrollY = nextY
            if (stop && bornRef.current.inView && bornRef.current.born && !dragging && Math.abs(dy) > 1) {
                spinVel = Math.max(-6, Math.min(6, spinVel + dy * 0.0018))
            }
            if (!stop) return
            layoutDirty = true
        }

        const onDocumentClick = (event: MouseEvent) => {
            if (event.button !== 0) return
            colorDirty = true
            if (bornRef.current.inView && bornRef.current.born) {
                spawnWave(18, 9.5, 920)
            }
        }

        const onTransitionRun = (event: TransitionEvent) => {
            if (event.propertyName !== 'scale' && event.propertyName !== 'translate') return
            scaling = true
            layoutDirty = true
            wake()
        }
        const onTransitionEnd = (event: TransitionEvent) => {
            if (event.propertyName !== 'scale' && event.propertyName !== 'translate') return
            scaling = false
            layoutDirty = true
        }
        const refresh = () => {
            layoutDirty = true
            colorDirty = true
        }
        fieldRefreshRef.current.add(refresh)
        field.addEventListener('transitionrun', onTransitionRun)
        field.addEventListener('transitionend', onTransitionEnd)
        field.addEventListener('transitioncancel', onTransitionEnd)
        window.addEventListener('scroll', onLayout, { passive: true })
        window.addEventListener('resize', onLayout, { passive: true })
        document.addEventListener('click', onDocumentClick)

        let live = false
        let due = false
        let skip = 0
        let nowFrame = 0

        const orreryJob: FrameJob = {
            read: () => {
                nowFrame = performance.now()
                const paused = field.classList.contains('is-paused')
                live = !paused && field.classList.contains('is-born')
                if (!live) {
                    last = 0
                    return
                }
                if (!last) last = nowFrame
                const dt = Math.min(0.08, Math.max(0, (nowFrame - last) / 1000))
                last = nowFrame

                if (scaling) layoutDirty = true
                if (layoutDirty) {
                    layoutDirty = false
                    const box = sticky.getBoundingClientRect()
                    const anchorBox = anchor.getBoundingClientRect()
                    const fieldBox = field.getBoundingClientRect()
                    boxLeft = box.left
                    boxTop = box.top
                    boxWidth = Math.round(box.width)
                    boxHeight = Math.round(box.height)
                    cx = anchorBox.left - boxLeft
                    cy = anchorBox.top - boxTop
                    fieldLocalWidth = Math.max(1, field.offsetWidth)
                    fieldScreenHeight = Math.max(1, fieldBox.height)
                    reach = fieldScreenHeight * LINK_REACH
                    veilX = boxWidth * 0.58
                    const titleEl = titleRef.current
                    if (titleEl) {
                        const tr = titleEl.getBoundingClientRect()
                        titleExclude = {
                            left: 0,
                            top: 0,
                            right: tr.right - boxLeft + 32,
                            bottom: tr.bottom - boxTop + 56
                        }
                    } else {
                        titleExclude = null
                    }
                    rowAnchors = rowRefs.current.map(row => {
                        if (!row) return null
                        const r = row.getBoundingClientRect()
                        if (r.width === 0 || r.height === 0) return null
                        veilX = Math.min(veilX, r.left - boxLeft - 28)

                        return {
                            x: r.left - boxLeft - 14,
                            y: r.top - boxTop + r.height * 0.36
                        }
                    })
                    resize = canvas.width !== boxWidth || canvas.height !== boxHeight
                }
                if (colorDirty) {
                    colorDirty = false
                    const cs = getComputedStyle(root)
                    inkRgb = hexToRgb(cs.getPropertyValue('--ink') || '#0e0e0d')
                    emberRgb = hexToRgb(root.style.getPropertyValue('--ember') || cs.getPropertyValue('--ember') || '#ff5b2e')
                }

                // Prune completed shockwaves and find the strongest wave currently active.
                let primaryWaveR = 0
                let primaryWaveStrength = 0
                for (let i = waves.length - 1; i >= 0; i--) {
                    const w = waves[i]
                    const p = (nowFrame - w.born) / w.dur
                    if (p >= 1) {
                        waves.splice(i, 1)
                        continue
                    }
                    const e = 1 - Math.pow(1 - Math.max(0, p), 3)
                    const curR = w.startR + (w.maxR - w.startR) * e
                    const curS = w.strength * (1 - p)
                    if (curS > primaryWaveStrength) {
                        primaryWaveR = curR
                        primaryWaveStrength = curS
                    }
                }

                if (!dragging) {
                    if (Math.abs(spinVel) > 0.006) {
                        spinVel *= Math.pow(SPIN_FRICTION, dt * 60)
                    } else {
                        spinVel = 0
                    }
                }

                const screenScale = fieldScreenHeight / 640
                const currentActiveId = activeIdRef.current
                const lockSource = lockSourceRef.current
                const localPtrX = pointer && !dragging ? pointer.x - boxLeft : null
                const localPtrY = pointer && !dragging ? pointer.y - boxTop : null

                const meta = bodiesMetaRef.current
                for (let i = 0; i < orrery.length; i++) {
                    const isLocked = currentActiveId !== null && meta[i]?.repo.id === currentActiveId
                    const mode = isLocked ? (lockSource === 'direct' ? 'direct' : 'row') : 'none'
                    const slew = mode === 'row'
                        ? stageTargetAngle(
                            orrery[i].angle,
                            orrery[i].radius * screenScale,
                            cx,
                            cy,
                            boxWidth,
                            boxHeight,
                            veilX,
                            68,
                            titleExclude,
                            i < rowAnchors.length ? rowAnchors[i]?.y ?? null : null
                        )
                        : null

                    stepOrreryBody(orrery[i], {
                        dt,
                        scale: screenScale,
                        cx,
                        cy,
                        spinVel,
                        lockMode: mode,
                        slewTarget: slew,
                        pointerX: localPtrX,
                        pointerY: localPtrY,
                        waveRadius: primaryWaveR,
                        waveStrength: primaryWaveStrength
                    })
                }

                if (!dragging) {
                    guestAngle = normAngle(guestAngle + ((Math.PI * 2) / 30 + spinVel) * dt)
                    casesAngle = normAngle(casesAngle + ((Math.PI * 2) / 70 + spinVel * 0.85) * dt)
                }

                const highRate = resize
                    || scaling
                    || pointerDirty
                    || dragging
                    || Math.abs(spinVel) > 0.02
                    || waves.length > 0
                    || currentActiveId !== null
                due = highRate || skip++ % 2 === 0
                pointerDirty = false
            },
            write: () => {
                if (!live || !due) return
                if (resize) {
                    canvas.width = boxWidth
                    canvas.height = boxHeight
                    resize = false
                }

                const cssScale = Math.max(0.05, fieldScreenHeight / fieldLocalWidth)
                const localUnit = fieldLocalWidth / 640
                const screenScale = fieldScreenHeight / 640
                const meta = bodiesMetaRef.current
                const currentActiveId = activeIdRef.current
                let activeIndex = -1

                // 1. Write GPU translate3d transforms for planets, moons, guest, and circular text ring.
                for (let i = 0; i < orrery.length; i++) {
                    const b = orrery[i]
                    if (currentActiveId !== null && meta[i]?.repo.id === currentActiveId) activeIndex = i
                    const trackEl = trackRefs.current[i]
                    if (trackEl) {
                        const lx = (b.x - cx) / cssScale
                        const ly = (b.y - cy) / cssScale
                        trackEl.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0)`
                    }
                    const moonEl = moonTrackRefs.current[i]
                    if (moonEl && b.moonDuration > 0) {
                        const mr = (NODES[i].size + 13) * localUnit
                        const mx = Math.cos(b.moonAngle) * mr
                        const my = Math.sin(b.moonAngle) * mr
                        moonEl.style.transform = `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0)`
                    }
                }

                const guestTrack = guestTrackRef.current
                const guestIn = guestRef.current?.classList.contains('is-in') ?? false
                const guestScreenR = 240 * screenScale
                const gxScreen = cx + Math.cos(guestAngle) * guestScreenR
                const gyScreen = cy + Math.sin(guestAngle) * guestScreenR
                if (guestTrack) {
                    const glx = Math.cos(guestAngle) * 240 * localUnit
                    const gly = Math.sin(guestAngle) * 240 * localUnit
                    guestTrack.style.transform = `translate3d(${glx.toFixed(2)}px, ${gly.toFixed(2)}px, 0)`
                }
                if (casesCanvas) {
                    casesCanvas.style.transform = `rotate(${((casesAngle * 180) / Math.PI).toFixed(2)}deg)`
                }

                // Update live astronomical HUD telemetry text without React re-renders.
                if (activeIndex >= 0 && meta[activeIndex]) {
                    const { repo } = meta[activeIndex]
                    const merges = `${repo.prs.length} ${repo.prs.length === 1 ? 'merge' : 'merges'}`
                    setHud(`${repo.repo} · ${merges} · ${formatStars(repo.stars)} stars · click planet to inspect`)
                } else if (dragging || Math.abs(spinVel) > 0.35) {
                    const degPerSec = Math.round(spinVel * (180 / Math.PI))
                    setHud(`ω ${degPerSec >= 0 ? '+' : ''}${degPerSec}°/s · keplerian shear`)
                } else {
                    setHud(`${repoCount} repositories · ${period} · drag orbit to spin`)
                }

                // 2. Paint 1x-DPR orbital canvas: shockwaves, comet wakes, plexus chords, and target-lock tethers.
                ctx.clearRect(0, 0, boxWidth, boxHeight)
                const inkColor = (a: number) => `rgba(${inkRgb[0]},${inkRgb[1]},${inkRgb[2]},${a.toFixed(3)})`
                const emberColor = (a: number) => `rgba(${emberRgb[0]},${emberRgb[1]},${emberRgb[2]},${a.toFixed(3)})`
                const veilStart = boxWidth * 0.48
                const veilEnd = Math.max(veilStart + 1, veilX + 24)
                const stageFade = (x: number) => 1 - smoothstep(clamp01((x - veilStart) / (veilEnd - veilStart)))

                // Shockwave ripples.
                for (let i = 0; i < waves.length; i++) {
                    const w = waves[i]
                    const p = clamp01((nowFrame - w.born) / w.dur)
                    const e = 1 - Math.pow(1 - p, 3)
                    const r = w.startR + (w.maxR - w.startR) * e
                    const alpha = (1 - p) * (1 - p) * 0.46
                    if (alpha <= 0.005) continue
                    ctx.strokeStyle = emberColor(alpha)
                    ctx.lineWidth = 1.5
                    ctx.beginPath()
                    ctx.arc(cx, cy, r, 0, Math.PI * 2)
                    ctx.stroke()
                }

                // Curved comet wakes behind each orbiting body.
                const spinningHard = Math.abs(spinVel) > 0.55
                for (let i = 0; i < orrery.length; i++) {
                    const b = orrery[i]
                    const isActive = i === activeIndex
                    const fade = isActive ? 1 : stageFade(b.x)
                    if (fade <= 0.03) continue
                    const effR = Math.hypot(b.x - cx, b.y - cy)
                    if (effR < 8) continue
                    const curAngle = Math.atan2(b.y - cy, b.x - cx)
                    const speed = Math.abs(b.omega)
                    const tail = Math.min(0.92, Math.max(0.15, speed * 0.34))
                    const dir = b.omega >= 0 ? -1 : 1
                    const midAngle = curAngle + dir * tail * 0.45
                    const endAngle = curAngle + dir * tail
                    const ccw = dir < 0
                    const useEmber = isActive || NODES[i].variant === 'accent' || spinningHard

                    ctx.strokeStyle = useEmber
                        ? emberColor((isActive ? 0.28 : 0.16) * fade)
                        : inkColor(0.1 * fade)
                    ctx.lineWidth = 1.1
                    ctx.beginPath()
                    ctx.arc(cx, cy, effR, curAngle + dir * tail * 0.42, endAngle, ccw)
                    ctx.stroke()

                    ctx.strokeStyle = useEmber
                        ? emberColor((isActive ? 0.68 : Math.min(0.46, 0.22 + speed * 0.07)) * fade)
                        : inkColor(Math.min(0.32, 0.15 + speed * 0.05) * fade)
                    ctx.lineWidth = isActive ? 2.2 : 1.55
                    ctx.beginPath()
                    ctx.arc(cx, cy, effR, curAngle, midAngle, ccw)
                    ctx.stroke()
                }

                // Constellation plexus chords (attenuated behind the PR list veil so text stays pure bone).
                const pts: { x: number; y: number; hot: boolean }[] = []
                for (let i = 0; i < orrery.length; i++) {
                    pts.push({ x: orrery[i].x, y: orrery[i].y, hot: i === activeIndex })
                }
                if (guestIn) pts.push({ x: gxScreen, y: gyScreen, hot: false })
                pts.push({ x: cx, y: cy, hot: false })
                if (pointer && !dragging) {
                    pts.push({ x: pointer.x - boxLeft, y: pointer.y - boxTop, hot: true })
                }

                for (let a = 0; a < pts.length; a++) {
                    for (let b = a + 1; b < pts.length; b++) {
                        const d = Math.hypot(pts[b].x - pts[a].x, pts[b].y - pts[a].y)
                        if (d < 16 || d >= reach) continue
                        const fade = Math.min(stageFade(pts[a].x), stageFade(pts[b].x))
                        if (fade <= 0.02) continue
                        const t = 1 - d / reach
                        const hot = pts[a].hot || pts[b].hot
                        const alpha = t * Math.sqrt(t) * (hot ? 0.58 : LINK_STRENGTH) * fade
                        ctx.strokeStyle = hot ? emberColor(alpha) : inkColor(alpha)
                        ctx.lineWidth = hot ? 1.15 : 1
                        ctx.beginPath()
                        ctx.moveTo(pts[a].x, pts[a].y)
                        ctx.lineTo(pts[b].x, pts[b].y)
                        ctx.stroke()
                    }
                }

                // Target-lock orbital reticle and articulated planet-to-row schematic beam (full contrast above veil).
                if (activeIndex >= 0) {
                    const target = orrery[activeIndex]
                    const bodyR = NODES[activeIndex].size * screenScale
                    const retR = bodyR + 7

                    // Sun -> active planet dashed vector.
                    ctx.save()
                    ctx.setLineDash([4, 4])
                    ctx.strokeStyle = emberColor(0.54)
                    ctx.lineWidth = 1.15
                    ctx.beginPath()
                    ctx.moveTo(cx, cy)
                    ctx.lineTo(target.x, target.y)
                    ctx.stroke()
                    ctx.restore()

                    // Counter-rotating dual-arc orbital reticle.
                    const spin = nowFrame * 0.0015
                    ctx.strokeStyle = emberColor(0.92)
                    ctx.lineWidth = 1.65
                    ctx.beginPath()
                    ctx.arc(target.x, target.y, retR, spin, spin + 1.35)
                    ctx.stroke()
                    ctx.beginPath()
                    ctx.arc(target.x, target.y, retR, spin + Math.PI, spin + Math.PI + 1.35)
                    ctx.stroke()

                    // Articulated NASA-style schematic leader rail into the featured PR row.
                    const rowAnchor = activeIndex < featured.length ? rowAnchors[activeIndex] : null
                    if (rowAnchor && rowAnchor.x > target.x + retR + 18) {
                        const dy = rowAnchor.y - target.y
                        const elbowX = Math.min(
                            rowAnchor.x - 48,
                            Math.max(target.x + retR + 20, target.x + Math.min(135, Math.abs(dy) * 0.36))
                        )
                        const dirAngle = Math.atan2(rowAnchor.y - target.y, elbowX - target.x)
                        const sx = target.x + Math.cos(dirAngle) * retR
                        const sy = target.y + Math.sin(dirAngle) * retR

                        ctx.strokeStyle = emberColor(0.84)
                        ctx.lineWidth = 1.3
                        ctx.beginPath()
                        ctx.moveTo(sx, sy)
                        ctx.lineTo(elbowX, rowAnchor.y)
                        ctx.lineTo(rowAnchor.x, rowAnchor.y)
                        ctx.stroke()

                        ctx.fillStyle = emberColor(0.84)
                        ctx.beginPath()
                        ctx.arc(elbowX, rowAnchor.y, 2, 0, Math.PI * 2)
                        ctx.fill()

                        // Traveling telemetry signal pulse along the leader line.
                        const seg1 = Math.hypot(elbowX - sx, rowAnchor.y - sy)
                        const seg2 = Math.max(0, rowAnchor.x - elbowX)
                        const totalLen = seg1 + seg2
                        if (totalLen > 8) {
                            const travel = (nowFrame * 0.3) % totalLen
                            let px = sx
                            let py = sy
                            if (travel <= seg1 && seg1 > 0) {
                                const u = travel / seg1
                                px = sx + (elbowX - sx) * u
                                py = sy + (rowAnchor.y - sy) * u
                            } else {
                                px = elbowX + (travel - seg1)
                                py = rowAnchor.y
                            }
                            ctx.fillStyle = emberColor(1)
                            ctx.beginPath()
                            ctx.arc(px, py, 2.8, 0, Math.PI * 2)
                            ctx.fill()
                        }
                    }
                }
            }
        }

        const wake = () => {
            if (!bornRef.current.inView || !bornRef.current.born) return
            if (!stop) {
                last = 0
                stop = addLoop(orreryJob)
            }
        }
        wakePhysicsRef.current = wake

        const visible = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && !stop) {
                layoutDirty = true
                colorDirty = true
                last = 0
                stop = addLoop(orreryJob)
            } else if (!entry.isIntersecting && stop) {
                stop()
                stop = null
                last = 0
            }
        })
        visible.observe(section)

        return () => {
            stop?.()
            visible.disconnect()
            wakePhysicsRef.current = () => {}
            spawnWaveRef.current = () => {}
            fieldRefreshRef.current.delete(refresh)
            field.removeEventListener('transitionrun', onTransitionRun)
            field.removeEventListener('transitionend', onTransitionEnd)
            field.removeEventListener('transitioncancel', onTransitionEnd)
            section.removeEventListener('pointermove', onPointerMove)
            section.removeEventListener('pointerleave', onPointerLeave)
            section.removeEventListener('pointerdown', onDown)
            section.removeEventListener('pointermove', onDragMove)
            section.removeEventListener('pointerup', onDragEnd)
            section.removeEventListener('pointercancel', onDragEnd)
            window.removeEventListener('click', onCaptureClick, true)
            section.classList.remove('select-none')
            window.removeEventListener('scroll', onLayout)
            window.removeEventListener('resize', onLayout)
            document.removeEventListener('click', onDocumentClick)
            setCursor('')
        }
    }, [featured.length, period, repoCount])

    // Circular case list: drawn once at 1x DPR when approaching viewport, rotated purely on GPU.
    useEffect(() => {
        const section = sectionRef.current
        const field = fieldRef.current
        const canvas = casesRef.current
        if (!section || !field || !canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        let disposed = false
        let near = false
        let cancel: (() => void) | null = null
        let size = 0
        let lastDrawnWidth = 0
        let style: CSSStyleDeclaration | null = null
        const glyphs = new Map<string, number>()
        let measuredFont = -1

        const drawJob: FrameJob = {
            read: () => {
                if (disposed || !near) return
                size = field.offsetWidth
                if (!size) return
                style = getComputedStyle(field)
            },
            write: () => {
                if (disposed || !near || !size || !style) return
                const width = Math.round(size)
                if (width === lastDrawnWidth) return
                lastDrawnWidth = width
                if (canvas.width !== width) {
                    canvas.width = width
                    canvas.height = width
                }
                ctx.setTransform(1, 0, 0, 1, 0, 0)
                ctx.clearRect(0, 0, size, size)
                const scale = size / 640
                const radius = 240 * scale
                const circumference = Math.PI * 2 * radius
                const chars = Array.from(cases.repeat(2))
                const family = style.fontFamily || 'sans-serif'
                ctx.fillStyle = style.getPropertyValue('--ink').trim() || '#0e0e0d'
                ctx.globalAlpha = 0.4
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                const measure = (fontSize: number) => {
                    if (fontSize !== measuredFont) {
                        measuredFont = fontSize
                        glyphs.clear()
                    }
                    ctx.font = `400 ${fontSize}px ${family}`

                    return chars.map(char => {
                        const key = `${fontSize}:${char}`
                        const cached = glyphs.get(key)
                        if (cached !== undefined) return cached
                        const w = ctx.measureText(char).width
                        glyphs.set(key, w)

                        return w
                    })
                }
                let widths = measure(9 * scale)
                let advance = widths.reduce((sum, w) => sum + w, 0)
                if (advance > circumference) {
                    widths = measure(9 * scale * (circumference / advance))
                    advance = widths.reduce((sum, w) => sum + w, 0)
                }
                const gap = Math.max(0, (circumference - advance) / chars.length)
                ctx.translate(size / 2, size / 2)
                let angle = 0
                for (let i = 0; i < chars.length; i++) {
                    const step = ((widths[i] + gap) / circumference) * Math.PI * 2
                    angle += step / 2
                    ctx.save()
                    ctx.rotate(angle)
                    ctx.fillText(chars[i], 0, -radius)
                    ctx.restore()
                    angle += step / 2
                }
            }
        }
        const schedule = (force = false) => {
            if (disposed || !near) return
            if (force) lastDrawnWidth = 0
            cancel?.()
            cancel = requestFrame(drawJob)
        }

        const proximity = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return
            near = true
            proximity.disconnect()
            schedule()
        }, { rootMargin: '400px 0px' })
        proximity.observe(section)

        const observer = new ResizeObserver(() => schedule())
        observer.observe(field)
        document.fonts?.ready.then(() => {
            measuredFont = -1
            glyphs.clear()
            schedule(true)
        })

        return () => {
            disposed = true
            cancel?.()
            proximity.disconnect()
            observer.disconnect()
        }
    }, [cases])

    // The headline's full stop arcs along a curved ballistic capture trajectory into the guest orbit.
    useEffect(() => {
        const dot = titleDotRef.current
        const guest = guestRef.current
        const title = titleRef.current
        const field = fieldRef.current
        const anchor = anchorRef.current
        if (!dot || !guest || !title || !field || !anchor || prefersReducedMotion() || isLowPowerDevice() || window.innerWidth < 640) return

        const fly = document.createElement('div')
        fly.className = 'cn-fly'
        fly.setAttribute('aria-hidden', 'true')
        document.body.appendChild(fly)

        const DURATION = 780
        let state: 'text' | 'out' | 'orbit' | 'back' = 'text'
        let start = 0
        let fromX = 0
        let fromY = 0
        let size = 10
        let stop: (() => void) | null = null

        let pending: 'out' | 'back' | null = null
        let progress = 0
        let targetX = 0
        let targetY = 0
        let centerX = 0
        let centerY = 0

        const center = (el: Element) => {
            const r = el.getBoundingClientRect()

            return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
        }

        const flightJob: FrameJob = {
            read: () => {
                progress = Math.min(1, (performance.now() - start) / DURATION)
                const target = state === 'out' ? center(guest) : center(dot)
                const well = anchor.getBoundingClientRect()
                targetX = target.x
                targetY = target.y
                centerX = well.left
                centerY = well.top
            },
            write: () => {
                const pt = ballisticCapturePoint(fromX, fromY, targetX, targetY, centerX, centerY, progress)
                const stretch = 1 + Math.sin(progress * Math.PI) * 0.28
                fly.style.transform = `translate3d(${(pt.x - size / 2).toFixed(1)}px, ${(pt.y - size / 2).toFixed(1)}px, 0) scale(${stretch.toFixed(3)})`
                if (progress < 1) return
                stop?.()
                stop = null
                fly.classList.remove('is-flying')
                if (state === 'out') {
                    state = 'orbit'
                    guest.classList.add('is-in')
                    const fieldScale = field.getBoundingClientRect().height / 640
                    spawnWaveRef.current(240 * fieldScale, 7, 680)
                } else {
                    state = 'text'
                    dot.classList.remove('is-away')
                }
            }
        }
        const flyJob = flyJobRef.current
        flyJob.read = () => {
            const r = title.getBoundingClientRect()
            const middle = (r.top + r.bottom) / 2 / window.innerHeight
            const born = field.classList.contains('is-born')
            pending = null
            if (state === 'text' && born && middle < 0.62) pending = 'out'
            else if (state === 'orbit' && (!born || middle > 0.72)) pending = 'back'
            if (!pending) return
            const from = pending === 'out' ? center(dot) : center(guest)
            fromX = from.x
            fromY = from.y
            size = Math.max(6, (field.offsetWidth / 640) * 12)
        }
        flyJob.write = () => {
            if (!pending) return
            const direction = pending
            pending = null
            fly.style.width = `${size}px`
            fly.style.height = `${size}px`
            fly.style.transform = `translate3d(${(fromX - size / 2).toFixed(1)}px, ${(fromY - size / 2).toFixed(1)}px, 0)`
            fly.classList.add('is-flying')
            if (direction === 'out') dot.classList.add('is-away')
            else guest.classList.remove('is-in')
            state = direction
            start = performance.now()
            stop?.()
            stop = addLoop(flightJob)
        }

        return () => {
            flyJob.read = undefined
            flyJob.write = undefined
            stop?.()
            fly.remove()
        }
    }, [])

    // The centre disc opens in place; Escape or an outside press closes it.
    useEffect(() => {
        if (!centerOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') dispatchCenter({ type: 'escape' })
        }
        const onDown = (event: PointerEvent) => {
            if (!centerRef.current?.contains(event.target as Node)) dispatchCenter({ type: 'outside' })
        }
        window.addEventListener('keydown', onKey)
        document.addEventListener('pointerdown', onDown)

        return () => {
            window.removeEventListener('keydown', onKey)
            document.removeEventListener('pointerdown', onDown)
        }
    }, [centerOpen])

    return (
        <section ref={sectionRef} id='open-source' data-tone='bone' className='cn-section tone-bone relative'>
            <div ref={stickyRef} className='cn-sticky'>
                <div ref={anchorRef} className='cn-anchor' aria-hidden>
                    <div ref={fieldRef} className='cn-field is-paused select-none'>
                        <svg viewBox='-320 -320 640 640' className='pointer-events-none absolute inset-0 size-full overflow-visible'>
                            {RINGS.map((r, index) => (
                                <circle
                                    key={r}
                                    r={r}
                                    className={cn(
                                        'cn-ring',
                                        activeId !== null && bodies[index]?.repo.id === activeId && 'is-active'
                                    )}
                                />
                            ))}
                        </svg>

                        <div ref={wheelRef} className='cn-wheel absolute inset-0'>
                            <canvas ref={casesRef} aria-hidden className='cn-cases absolute inset-0 size-full' />

                            <div
                                ref={guestTrackRef}
                                data-guest
                                data-dur='30'
                                className='cn-track'
                                style={{
                                    ['--r' as string]: '240',
                                    ['--dur' as string]: '30s',
                                    ['--a' as string]: '0deg',
                                    ['--delay' as string]: '0s'
                                }}
                            >
                                <div className='cn-offset'>
                                    <div ref={guestRef} className='cn-guest' />
                                </div>
                            </div>

                            {bodies.map(({ repo, pr }, index) => {
                                const node = NODES[index]
                                const Icon = REPO_MARKS.get(repo.id)
                                const phaseFrac = (((node.restAngle % 360) + 360) % 360) / 360
                                const delay = `${(-phaseFrac * node.duration).toFixed(2)}s`
                                const isActive = repo.id === activeId

                                return (
                                    <div
                                        key={node.radius}
                                        ref={el => {
                                            trackRefs.current[index] = el
                                        }}
                                        data-track
                                        data-dur={node.duration}
                                        data-angle={node.restAngle}
                                        className='cn-track'
                                        style={{
                                            ['--r' as string]: String(node.radius),
                                            ['--s' as string]: String(node.size),
                                            ['--dur' as string]: `${node.duration}s`,
                                            ['--a' as string]: `${node.restAngle}deg`,
                                            ['--delay' as string]: delay
                                        }}
                                    >
                                        <div className='cn-offset'>
                                            <div
                                                ref={el => {
                                                    counterRefs.current[index] = el
                                                }}
                                                className='cn-counter'
                                                style={{
                                                    ['--dur' as string]: `${node.duration}s`,
                                                    ['--a' as string]: `${node.restAngle}deg`,
                                                    ['--delay' as string]: delay
                                                }}
                                            >
                                                <button
                                                    type='button'
                                                    tabIndex={-1}
                                                    onPointerEnter={() => selectTarget(repo.id, 'direct')}
                                                    onPointerLeave={() => selectTarget(null, 'none')}
                                                    onClick={event => {
                                                        event.stopPropagation()
                                                        openArchive(repo.id)
                                                    }}
                                                    className={cn(
                                                        'cn-body',
                                                        `is-${node.variant}`,
                                                        isActive && 'is-active'
                                                    )}
                                                >
                                                    {Icon
                                                        ? <Icon className='size-[48%] stroke-[1.8]' />
                                                        : (
                                                            <span
                                                                className='font-bold leading-none'
                                                                style={{ fontSize: `calc(${node.size} * var(--u))` }}
                                                            >
                                                                {repo.project.charAt(0).toUpperCase()}
                                                            </span>
                                                        )}
                                                </button>

                                                <span
                                                    className={cn(
                                                        'cn-label',
                                                        !node.labelled && 'is-hover-only',
                                                        isActive && 'is-active'
                                                    )}
                                                >
                                                    <span>{repo.project.toLowerCase()} #{pr.number}</span>
                                                    {isActive && (
                                                        <span className='cn-label-meta'>
                                                            · {formatStars(repo.stars)} ★
                                                        </span>
                                                    )}
                                                </span>
                                            </div>

                                            {node.moon && (
                                                <div
                                                    ref={el => {
                                                        moonTrackRefs.current[index] = el
                                                    }}
                                                    className='cn-track cn-moon-track'
                                                    style={{
                                                        ['--r' as string]: String(node.size + 13),
                                                        ['--dur' as string]: `${node.moon}s`,
                                                        ['--a' as string]: '-135deg',
                                                        ['--delay' as string]: `${(-(225 / 360) * node.moon).toFixed(2)}s`
                                                    }}
                                                >
                                                    <div className='cn-offset'>
                                                        <div className='cn-moon' />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>

                <div aria-hidden className='cn-veil pointer-events-none absolute inset-y-0 right-0 z-[2]' />
                <div aria-hidden className='cn-title-veil pointer-events-none absolute left-0 top-0 z-[2]' />
                <canvas ref={plexusRef} aria-hidden className='cn-plexus pointer-events-none absolute inset-0 z-[5] size-full' />

                <div
                    ref={centerRef}
                    role='button'
                    tabIndex={0}
                    aria-expanded={centerOpen}
                    aria-label='Your team next?'
                    onClick={event => {
                        event.stopPropagation()
                        dispatchCenter({ type: 'toggle' })
                    }}
                    onKeyDown={event => {
                        if (event.target !== event.currentTarget) return
                        if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            dispatchCenter({ type: 'toggle' })
                        }
                    }}
                    className={cn(
                        'cn-center absolute z-10 grid place-items-center rounded-full bg-ember text-ink',
                        centerOpen && 'is-open'
                    )}
                >
                    <span className='cn-center-inner flex flex-col items-center text-center opacity-0 pointer-events-none'>
                        <span className='text-small font-bold leading-tight'>Your team next?</span>
                        <a
                            href='#contact'
                            onClick={event => {
                                event.stopPropagation()
                                dispatchCenter({ type: 'cta' })
                            }}
                            className='mt-1.5 rounded-full bg-ink px-2.5 py-1 text-micro font-semibold text-bone transition-transform duration-150 hover:-translate-y-px active:scale-[0.97]'
                        >
                            Contact &darr;
                        </a>
                    </span>
                </div>
            </div>

            <div className='cn-flow z-20 grid gap-10 px-5 pb-16 sm:px-10 md:grid-cols-12 md:gap-8 md:pb-10 md:pt-28'>
                <div className='cn-copy-guard select-none md:col-span-6 md:self-start'>
                    <h2 ref={titleRef} className='cn-title display w-fit text-display font-bold'>
                        <span ref={prCountRef} className='tabular'>{prCount}</span> merges<Dot dotRef={titleDotRef} />
                        <br />
                        <span ref={starCountRef} className='tabular'>{stars}</span> stars
                        <br />
                        of pull<Dot />
                    </h2>
                    <p className='cn-hud mt-4 inline-flex items-center gap-2 rounded-full border border-ink/15 bg-bone/90 px-3 py-1 font-mono text-micro tabular text-muted-bone'>
                        <span aria-hidden className='size-1.5 shrink-0 rounded-full bg-ember' />
                        <span ref={hudTextRef}>
                            {repoCount} repositories · {period} · drag orbit to spin
                        </span>
                    </p>
                </div>

                <div className='md:col-span-5 md:col-start-8 md:self-center'>
                    <ul
                        className='cn-rows border-t border-ink/20'
                        data-has-active={activeId !== null ? 'true' : undefined}
                    >
                        {featured.map(({ repo, pr }, rowIndex) => {
                            const isActive = repo.id === activeId

                            return (
                                <li
                                    key={repo.id}
                                    ref={el => {
                                        rowRefs.current[rowIndex] = el
                                    }}
                                    className='cn-row relative border-b border-ink/20'
                                >
                                    <span
                                        aria-hidden
                                        className={cn(
                                            'pointer-events-none absolute -left-4 top-[1.35rem] hidden size-2 rounded-full bg-ember transition-transform duration-200 md:block',
                                            isActive ? 'scale-100' : 'scale-0'
                                        )}
                                    />
                                    <a
                                        href={pr.url}
                                        target='_blank'
                                        rel='noreferrer'
                                        onPointerEnter={() => selectTarget(repo.id, 'row')}
                                        onPointerLeave={() => selectTarget(null, 'none')}
                                        onFocus={() => selectTarget(repo.id, 'row')}
                                        onBlur={() => selectTarget(null, 'none')}
                                        data-active={isActive || undefined}
                                        className='group block py-3.5'
                                    >
                                        <span className='flex items-start justify-between gap-3'>
                                            <span className='block text-balance text-lead font-semibold leading-snug tracking-[-0.01em] transition-transform duration-200 ease-out group-data-[active=true]:translate-x-1.5'>
                                                {pr.title}
                                            </span>
                                            <ArrowUpRight
                                                aria-hidden
                                                className='mt-1 size-4 shrink-0 text-ink opacity-0 -translate-x-1 translate-y-1 transition-all duration-200 ease-out group-data-[active=true]:translate-x-0 group-data-[active=true]:translate-y-0 group-data-[active=true]:opacity-100'
                                            />
                                        </span>
                                        <span className='mt-1 flex items-baseline justify-between gap-4 text-small text-muted-bone'>
                                            <span className='min-w-0 truncate'>
                                                <span className='font-medium text-ink/85'>{repo.project}</span>
                                                <span className='cn-row-area ml-1.5 text-micro text-muted-bone'>
                                                    · {repo.area}
                                                </span>
                                            </span>
                                            <span className='shrink-0 font-mono text-data tabular'>
                                                #{pr.number}
                                                {repo.prs.length > 1 && ` (+${repo.prs.length - 1})`}
                                                {' · '}
                                                {formatStars(repo.stars)} stars
                                            </span>
                                        </span>
                                    </a>
                                </li>
                            )
                        })}
                    </ul>

                    <div className='mt-6 flex flex-wrap items-center gap-4'>
                        <button
                            type='button'
                            data-gravity-well
                            aria-haspopup='dialog'
                            onClick={() => openArchive(null)}
                            className='group inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-small font-semibold text-bone transition-all duration-150 ease-out hover:-translate-y-0.5 hover:bg-ink-2 active:scale-[0.97]'
                        >
                            <span>All {prCount} pull requests</span>
                            <ArrowRight
                                className='size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5'
                                aria-hidden
                            />
                        </button>
                        <span className='font-mono text-micro tabular text-muted-bone'>
                            across {repoCount} repos
                        </span>
                    </div>
                </div>
            </div>

            <PullRequestSheet
                open={sheetOpen}
                onClose={() => setSheetOpen(false)}
                contributions={contributions}
                prCount={prCount}
                stars={stars}
                period={period}
                focusRepoId={sheetRepoId}
                onClearFocusRepo={() => setSheetRepoId(null)}
            />
        </section>
    )
}
