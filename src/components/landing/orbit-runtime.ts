import type { FrameJob } from '@/lib/frame'
import type { FocusEvent as FocusAction, FocusState, HitCard } from '@/lib/physics'
import type { OrbitCard } from '@/types'

import { addLoop, requestFrame } from '@/lib/frame'
import {
    clamp01,
    easeInOutCubic,
    easeOutCubic,
    pinProgress,
    prefersReducedMotion
} from '@/lib/motion'
import {
    FLOOD_MASK,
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

import { ORBIT_CARDS } from '@/constants/client'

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

export interface OrbitStageElements {
    wrap: HTMLDivElement
    stage: HTMLDivElement
    flood: HTMLElement
    disc: HTMLDivElement
    manifest: HTMLDivElement
    ringField: HTMLDivElement
    ringEl: HTMLDivElement
    ringSpin: HTMLDivElement
    layer: HTMLDivElement
    world: HTMLDivElement
    hint: HTMLDivElement
    getOverlay: () => HTMLDivElement | null
    getSlideCount: () => number
    setFocused: (card: OrbitCard | null) => void
    stepSlide: (delta: number) => void
    registerFloodJob: (job: FrameJob) => void
    registerControls: (controls: {
        openFocus: (index: number) => void
        closeFocus: () => void
        placeFocus: () => void
    }) => void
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

export const mountOrbitStage = (els: OrbitStageElements): (() => void) => {
    const {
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
        hint
    } = els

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
    let vw = window.innerWidth
    let vh = window.innerHeight
    let sphereTarget = 600
    let cardBase = 170
    let perspective = 1800
    let radius = 0
    let cardFactor = 1
    const cards: CardState[] = []
    const hits: HitCard[] = []

    const sizeCards = () => {
        vw = window.innerWidth
        vh = window.innerHeight
        sphereTarget = Math.max(380, Math.min(780, vw * 0.42))
        perspective = sphereTarget * 3
        cardBase = Math.max(110, Math.min(200, vw * 0.118))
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
        const frag = document.createDocumentFragment()
        ORBIT_CARDS.forEach((data, index) => {
            const el = document.createElement('div')
            el.className = 'orbit-card'
            const img = document.createElement('img')
            img.src = data.thumbSrc
            img.alt = ''
            img.decoding = 'async'
            img.draggable = false
            el.style.opacity = '0'
            el.style.pointerEvents = 'none'
            el.append(img)
            frag.append(el)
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
        world.append(frag)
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
        if (focus.phase === 'closed') els.setFocused(null)
    }
    const applyBox = (box: Box) => {
        const overlay = els.getOverlay()
        if (!overlay) return
        overlay.style.left = `${box.left}px`
        overlay.style.top = `${box.top}px`
        overlay.style.width = `${box.width}px`
        overlay.style.height = `${box.height}px`
        placed = box
    }
    const placeOverlay = () => {
        const overlay = els.getOverlay()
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
        ], { duration: 600, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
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
        els.setFocused(card.data)
        pending = { box: targetBox(index), from: cardBox(index) }
        placeOverlay()
        wakeOrbit()
    }
    const startClose = (index: number, from: Box | null, session: number) => {
        overlayAnim?.cancel()
        overlayAnim = null
        const target = cardBox(index)
        const base = placed ?? targetBox(index)
        const overlay = els.getOverlay()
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
            wakeOrbit()
        }
    }
    const closeFocus = () => {
        const index = focus.index
        if (index === null || focus.phase === 'closing') return
        const session = focus.session
        const base = placed
        pending = null
        dispatchFocus({ type: 'close' })
        wakeOrbit()
        closeCancel?.()
        closeCancel = null
        if (overlayAnim && els.getOverlay()) {
            closeCancel = requestFrame({
                read: () => {
                    const overlay = els.getOverlay()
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
        const overlay = els.getOverlay()
        if (!overlay) return
        closeCancel?.()
        closeCancel = null
        overlayAnim?.cancel()
        overlayAnim = null
        applyBox(box)
        dispatchFocus({ type: 'finish', session: focus.session })
    }
    els.registerControls({ openFocus, closeFocus, placeFocus: placeOverlay })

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
    let lastDiscBg = ''
    let lastClip = ''
    let lastHint = ''
    let lastStageOp = ''
    let lastStageVis = ''
    let cardsCollapsed = false
    let rowsDirty = true
    let preserveFocus = false
    let stopOrbit: (() => void) | null = null
    let lastFrame = 0
    let idleSkip = 0

    const setCursor = (value: string) => {
        if (document.body.dataset.cursor !== value) document.body.dataset.cursor = value
    }
    const refreshAccent = () => {
        accentRgb = hexToRgb(root.style.getPropertyValue('--ember') || getComputedStyle(root).getPropertyValue('--ember'))
    }

    const wakeOrbit = () => {
        if (!active || stopOrbit) return
        lastFrame = 0
        stopOrbit = addLoop(orbitJob)
    }

    const writeFlood = (keepFocus = false) => {
        if (!rect) return
        const progress = floodProgress(raw)
        const col = floodCollapse(raw)
        const closed = progress >= 1
        const maxR = Math.hypot(vw, vh) / 2 * 1.05
        const r = floodRadius(progress, col, maxR)

        // Use GPU-composited scale() disc once the manifesto has closed (col > 0 or closed)
        // instead of full-viewport clip-path rasterization.
        if (closed) {
            if (lastClip !== 'hidden') {
                lastClip = 'hidden'
                flood.style.visibility = 'hidden'
                flood.style.clipPath = 'none'
            }
            const discScale = (r / FLOOD_MASK.minRadius).toFixed(4)
            disc.style.visibility = r > 0.5 ? 'visible' : 'hidden'
            disc.style.transform = `scale(${discScale})`
            const color = col > 0 ? `rgb(${floodRgb(col, accentRgb).join(',')})` : ''
            if (color !== lastDiscBg) {
                lastDiscBg = color
                disc.style.transition = col > 0 ? 'none' : ''
                disc.style.backgroundColor = color
            }
        } else {
            disc.style.visibility = 'hidden'
            if (flood.style.visibility === 'hidden') flood.style.visibility = ''
            const clip = progress <= 0.001 ? 'none' : `circle(${r.toFixed(1)}px at 50% 50%)`
            if (clip !== lastClip) {
                lastClip = clip
                flood.style.clipPath = clip
            }
        }
        flood.classList.toggle('is-collapsing', col > 0)
        flood.classList.toggle('is-closed', closed)

        if (!closed || !wasClosed) {
            const grow = clamp01((progress - TEXT_GROW_START) / (1 - TEXT_GROW_START))
            const eased = grow * grow * grow
            const scale = 1 + eased * TEXT_GROW_MAX
            const fade = 1 - clamp01((progress - 0.94) / 0.06)
            const center = (rows.length - 1) / 2
            rows.forEach((row, i) => {
                const d = center ? (i - center) / center : 0
                row.style.transform = grow > 0
                    ? `translate3d(0, ${((rowOffsets[i] ?? 0) * (scale - 1)).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateX(${(d * TEXT_TILT * eased).toFixed(2)}deg)`
                    : ''
                row.style.opacity = fade < 1 ? fade.toFixed(3) : ''
            })

            const ringT = clamp01((vh - rect.top) / (vh + FLOOD_MASK.start * (rect.height - vh)))
            const ringE = easeOutCubic(ringT)
            const grown = 0.62 + 0.38 * ringE
            ringField.style.transform = `translate3d(0, ${((1 - ringE) * -0.24 * vh).toFixed(1)}px, 0)`
            ringEl.style.transform = `scale(${(Math.pow(clamp01(1 - progress / 0.5), 1.3) * grown).toFixed(3)})`
            ringSpin.style.transform = `scale(${(Math.pow(clamp01(1 - Math.max(0, progress - 0.1) / 0.5), 1.3) * grown).toFixed(3)})`
        }
        wasClosed = closed

        const hintIn = clamp01((progress - 0.9) / 0.1)
        const hintOut = 1 - clamp01((col - 0.18) / 0.12)
        const hintOpacity = (hintIn * hintOut).toFixed(2)
        if (hintOpacity !== lastHint) {
            lastHint = hintOpacity
            hint.style.opacity = hintOpacity
        }
        interactive = hintIn * hintOut > 0.5
        if (!interactive && !keepFocus) closeFocus()

        const stageOpacity = (1 - clamp01((col - 0.95) / 0.05)).toFixed(2)
        if (stageOpacity !== lastStageOp) {
            lastStageOp = stageOpacity
            stage.style.opacity = stageOpacity
        }
        const stageVis = Number(stageOpacity) < 0.02 ? 'hidden' : ''
        let toneChanged = false
        if (stageVis !== lastStageVis) {
            lastStageVis = stageVis
            stage.style.visibility = stageVis
            toneChanged = true
        }
        const headerCovered = r > Math.hypot(vw / 2, vh / 2 - 40)
        const tone = col > FLOOD_MASK.explodeStart && headerCovered ? 'bone' : headerCovered && col === 0 ? 'ember' : 'ink'
        if (stage.dataset.tone !== tone) {
            stage.dataset.tone = tone
            toneChanged = true
        }
        if (toneChanged) window.dispatchEvent(new CustomEvent('gravity:tone'))

        // Mount and animate the 24-card sphere right as the flood corners pull back,
        // fading smoothly from 0 so cards never ghost over full-bleed copy or pop in abruptly.
        if (progress > 0.04 && col < SUCK_END) ensureCards()

        const shouldRun = rect.top < 80 && rect.bottom > -200 && progress > 0.06 && col < SUCK_END
        if (shouldRun !== active) {
            active = shouldRun
            layer.classList.toggle('is-active', active)
            layer.style.visibility = active ? 'visible' : 'hidden'
            if (active) {
                ensureCards()
                wakeOrbit()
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
        const engaged = focus.index !== null && focus.phase !== 'closing'
        const col = floodCollapse(raw)
        const isIdleSpin = raw >= ENTRY_DONE && col === 0 && !dragging && hovered === null && Math.abs(velY) <= 0.02 && Math.abs(velX) <= 0.02 && !engaged && focusAmt === 0

        // Gentle idle auto-spin moves <0.4px per 33ms: run at 30fps while settled, 60fps during scroll/drag.
        if (isIdleSpin && idleSkip++ % 2 === 1) return

        const dt = lastFrame ? Math.min(0.06, (now - lastFrame) / 1000) : 1 / 60
        lastFrame = now

        const entry = easeOutCubic(clamp01(raw / ENTRY_DONE))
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
            focusAmt = clamp01(focusAmt + (engaged ? 1 : -1) * dt * 2.2)
            spinDamp += ((engaged || focusAmt > 0.02 ? 0 : 1) - spinDamp) * Math.min(1, dt * 3)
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

            const entryFade = clamp01((floodProgress(raw) - 0.06) / 0.22)
            const dim = (1 - (1 - FOCUS_DIM) * easeInOutCubic(focusAmt)) * entryFade
            for (let i = 0; i < cards.length; i++) {
                const card = cards[i]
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
                card.el.style.transform = `translate3d(${(card.sx - card.w / 2 + magX).toFixed(1)}px, ${(card.sy - card.h / 2 + magY).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`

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
            }

            // Pause projection while lightbox is fully open and orbit has settled.
            if (engaged && focusAmt >= 1 && spinDamp < 0.01 && stopOrbit) {
                stopOrbit()
                stopOrbit = null
            }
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
            const far = rect.bottom < -vh || rect.top > vh * 2
            if (far && wasFar) return
            wasFar = far
            const preserve = preserveFocus
            preserveFocus = false
            writeFlood(preserve)
        }
    }
    els.registerFloodJob(floodJob)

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
        wakeOrbit()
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
        const total = els.getSlideCount()
        if (total < 1) return
        if (event.key === 'ArrowRight') {
            event.preventDefault()
            els.stepSlide(1)
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault()
            els.stepSlide(-1)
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
    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('keydown', onKey)
    document.addEventListener('click', onAccent)
    updateFlood()
    window.dispatchEvent(new CustomEvent('gravity:tone', { detail: { dirty: true } }))

    return () => {
        stopOrbit?.()
        floodCancel?.()
        resizeCancel?.()
        closeCancel?.()
        overlayAnim?.cancel()
        els.registerFloodJob({})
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
        disc.style.visibility = 'hidden'
        flood.style.visibility = ''
        flood.style.clipPath = ''
        world.replaceChildren()
        cards.length = 0
        hits.length = 0
        setCursor('')
    }
}
