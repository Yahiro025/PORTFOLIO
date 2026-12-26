import type { FC, ReactNode } from 'react'
import type { FrameJob } from '@/lib/frame'
import type { Satellite } from '@/lib/physics'
import type { OpenSourceProps } from '@/types'

import { useEffect, useRef } from 'react'
import { ArrowRight } from 'lucide-react'

import { HeroPortrait } from '@/components/landing/hero-portrait'
import { addLoop, requestFrame } from '@/lib/frame'
import {
    clamp01,
    finePointer,
    isLowPowerDevice,
    prefersReducedMotion,
    smoothstep,
    splitChars
} from '@/lib/motion'
import { satelliteEnvelope, stepSatellite } from '@/lib/physics'
import { cn, joinNames } from '@/lib/utils'

interface Transform {
    tx: number
    ty: number
    scale: number
}

const SMALL_ANGLE = Math.atan2(-111.5, 149)
const RING_ANGLE = Math.atan2(264, -1)
const DOCK_AT = 24
const UNDOCK_AT = 8
const SPINUP_MS = 850
const FLIGHT_MS = 1800
const FLIGHT_EASE = 'cubic-bezier(0.45, 0, 0.15, 1)'
const MAX_STEP = 1 / 60
// Must match the `stage` variant in globals.css: the name only runs behind the head when there is room beside it.
const STAGE_QUERY = '(min-width: 1024px) and (min-height: 620px) and (min-aspect-ratio: 6/5)'
// Silhouette of the portrait cutout, as fractions of its rendered height.
const HEAD_HALF = 0.225
const SHOULDER_HALF = 0.375
const CHIN = 0.68

const makeSatellite = (homeA: number, apoOffset: number): Satellite => ({
    homeR: 0,
    homeA,
    apoOffset,
    reachMax: 0,
    coreMin: 0,
    theta: homeA,
    vel: 0,
    apo: 0,
    peri: 0,
    apoAng: homeA,
    resting: true,
    loops: 0,
    active: 0,
    gate: 0,
    accel: 0,
    x: 0,
    y: 0,
    guide: null
})

const readout = (s: Satellite) => `${`${Math.round(s.x)}, ${Math.round(s.y)}`.padStart(9)}  a ${s.accel.toFixed(1).replace('-', '\u2212').padStart(5)}`

const transformString = (t: Transform) => `translate3d(${t.tx.toFixed(2)}px, ${t.ty.toFixed(2)}px, 0) scale(${t.scale.toFixed(4)})`

export const Hero: FC<OpenSourceProps> = ({ openSource }): ReactNode => {
    const proof = `Computer Science student at PUP Manila. ${openSource.prCount} pull requests merged across ${openSource.repoCount} open-source projects including ${joinNames(openSource.contributions.slice(0, 6).map(repo => repo.project))}.`
    const heroRef = useRef<HTMLElement>(null)
    const svgRef = useRef<SVGSVGElement>(null)
    const massRef = useRef<SVGCircleElement>(null)
    const smallRef = useRef<SVGCircleElement>(null)
    const ringRef = useRef<SVGCircleElement>(null)
    const ringHaloRef = useRef<SVGCircleElement>(null)
    const guideRefs = useRef<(SVGEllipseElement | null)[]>([])
    const focusRefs = useRef<(SVGCircleElement | null)[]>([])
    const frontRef = useRef<SVGSVGElement>(null)
    const smallFrontRef = useRef<SVGCircleElement>(null)
    const hudRef = useRef<HTMLDivElement>(null)
    const readoutRefs = useRef<(HTMLSpanElement | null)[]>([])
    const attractorRef = useRef<SVGCircleElement>(null)
    const taglineRef = useRef<HTMLParagraphElement>(null)
    const nameRef = useRef<HTMLSpanElement>(null)
    const proofRef = useRef<HTMLParagraphElement>(null)
    const heroFadeRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const hero = heroRef.current
        const svg = svgRef.current
        const mass = massRef.current
        const smallEl = smallRef.current
        const ringEl = ringRef.current
        const ringHaloEl = ringHaloRef.current
        const attractorEl = attractorRef.current
        const front = frontRef.current
        const smallFrontEl = smallFrontRef.current
        const hud = hudRef.current
        if (!hero || !svg || !mass || !smallEl || !ringEl || !attractorEl || !front || !smallFrontEl || !ringHaloEl || !hud) return

        const root = document.documentElement
        const reduced = prefersReducedMotion()
        const staticMode = reduced || isLowPowerDevice()
        const hasFinePointer = finePointer()
        const small = makeSatellite(SMALL_ANGLE, 0)
        const ring = makeSatellite(RING_ANGLE, 0.5)

        const dockTargetEl = document.getElementById('dock-target')

        const stage = window.matchMedia(STAGE_QUERY)
        const portrait = hero.querySelector<HTMLElement>('.hero-portrait')
        // Offsets ignore the parallax transform, unlike getBoundingClientRect.
        const portraitBox = { left: 0, top: 0, width: 0, height: 0 }

        let heroRect: DOMRect | null = null
        let dockTargetRect: DOMRect | null = null
        let dockTargetDirty = true
        let layoutPending = true
        let layoutReady = false
        let width = 0
        let height = 0
        let cx = 0
        let cy = 0
        let unit = 1
        let massR = 0
        let smallR = 0
        let ringOut = 0
        let headX = 0
        let chinY = 0
        let portraitH = 0
        let smallInFront = false
        let smallClear = true
        let hudOpacity = '0'
        let inView = true
        let docked = false
        let flying = false
        let flight: 'dock' | 'undock' | null = null
        let dockScrollY = 0
        let dockTransform: Transform = { tx: 0, ty: 0, scale: 1 }
        let clickAt: number | null = null
        let attractor = { x: 0, y: 0 }
        let reachLimit = Infinity
        let clicked = false
        let introDone = staticMode
        let introPending = !staticMode
        let stopLoop: (() => void) | null = null
        let last = 0
        let frameTick = 0
        let animation: Animation | null = null
        let spinTimer = 0
        let pendingClick: { x: number; y: number } | null = null
        let clickPoint: { x: number; y: number } | null = null
        let cancelScroll: (() => void) | null = null
        let cancelLayout: (() => void) | null = null
        let cancelClick: (() => void) | null = null

        const home = (s: Satellite) => ({ x: cx + s.homeR * Math.cos(s.homeA), y: cy + s.homeR * Math.sin(s.homeA) })

        const bounds = () => {
            const sh = home(small)
            const rh = home(ring)
            const left = Math.min(cx - massR, sh.x - smallR, rh.x - ringOut)
            const right = Math.max(cx + massR, sh.x + smallR, rh.x + ringOut)
            const top = Math.min(cy - massR, sh.y - smallR, rh.y - ringOut)
            const bottom = Math.max(cy + massR, sh.y + smallR, rh.y + ringOut)

            return { left, top, width: right - left, height: bottom - top }
        }

        const dockedTransform = (): Transform => {
            const box = bounds()
            const boxLeft = Number.isFinite(box.left) ? box.left : 0
            const boxTop = Number.isFinite(box.top) ? box.top : 0
            const boxWidth = Number.isFinite(box.width) ? Math.max(0, box.width) : 0
            const boxHeight = Number.isFinite(box.height) ? Math.max(0, box.height) : 0
            const scroll = Number.isFinite(dockScrollY) ? dockScrollY : 0
            const offscreen: Transform = { tx: -(boxLeft + boxWidth) - 60, ty: scroll, scale: 1 }
            const target = dockTargetRect
            if (!target) return offscreen
            const targetLeft = Number.isFinite(target.left) ? target.left : 0
            const targetTop = Number.isFinite(target.top) ? target.top : 0
            const targetWidth = Number.isFinite(target.width) ? Math.max(0, target.width) : 0
            const targetHeight = Number.isFinite(target.height) ? Math.max(0, target.height) : 0
            if (targetWidth === 0 || targetHeight === 0 || boxWidth === 0 || boxHeight === 0) return offscreen
            const scale = Math.min(targetWidth / boxWidth, targetHeight / boxHeight)
            if (!Number.isFinite(scale) || scale <= 0) return offscreen
            const tx = targetLeft + (targetWidth - boxWidth * scale) / 2 - scale * boxLeft
            const ty = targetTop + (targetHeight - boxHeight * scale) / 2 - scale * boxTop + scroll

            return {
                scale,
                tx: Number.isFinite(tx) ? tx : 0,
                ty: Number.isFinite(ty) ? ty : 0
            }
        }

        const updateHint = () => {
            root.classList.toggle('hint-live', introDone && !clicked && !docked && !flying && inView && !staticMode && window.scrollY <= DOCK_AT)
        }

        const guideHidden = [true, true]
        const drawGuide = (s: Satellite, index: number) => {
            const guide = guideRefs.current[index]
            const focus = focusRefs.current[index]
            if (!guide || !focus) return
            const g = s.guide
            if (!g) {
                if (guideHidden[index]) return
                guideHidden[index] = true
                guide.style.opacity = '0'
                focus.style.opacity = '0'

                return
            }
            guideHidden[index] = false
            const op = g.opacity.toFixed(2)
            guide.setAttribute('rx', g.rx.toFixed(1))
            guide.setAttribute('ry', g.ry.toFixed(1))
            guide.style.transform = `translate3d(${g.cx.toFixed(1)}px, ${g.cy.toFixed(1)}px, 0) rotate(${g.rot.toFixed(1)}deg)`
            guide.style.opacity = op
            focus.style.transform = `translate3d(${g.fx.toFixed(1)}px, ${g.fy.toFixed(1)}px, 0)`
            focus.style.opacity = op
        }

        const setSmallInFront = (next: boolean) => {
            if (smallInFront === next) return
            smallInFront = next
            smallEl.style.opacity = next ? '0' : ''
            smallFrontEl.style.opacity = next ? '1' : '0'
        }

        // The dot weaves: behind the head on one lap, in front on the next. It only changes layer
        // while clear of the portrait, so the swap is never visible. The ring always passes behind.
        const weave = () => {
            const half = portraitH * (small.y + smallR < chinY ? HEAD_HALF : SHOULDER_HALF)
            const clear = Math.abs(small.x - headX) > half + smallR
            if (clear && !smallClear && !docked && !flying) setSmallInFront(!smallInFront)
            smallClear = clear
        }

        const drawHud = (updateText: boolean) => {
            const level = Math.max(small.guide?.opacity ?? 0, ring.guide?.opacity ?? 0)
            const next = docked || flying ? '0' : clamp01(level * 2).toFixed(2)
            if (updateText && next !== '0' && next !== '0.00') {
                ;[small, ring].forEach((s, index) => {
                    const node = readoutRefs.current[index]
                    if (node) node.textContent = readout(s)
                })
            }
            if (next === hudOpacity) return
            hudOpacity = next
            hud.style.opacity = next
        }

        // Move SVG bodies via CSS translate3d so active orbits trigger zero SVG layout passes.
        const paint = (env: number, updateText: boolean) => {
            const sh = home(small)
            const rh = home(ring)
            const limit = 16 * (unit / 0.525)
            const recoilX = Math.max(-limit, Math.min(limit, -((small.x - sh.x) + (ring.x - rh.x)) * 0.045))
            const recoilY = Math.max(-limit, Math.min(limit, -((small.y - sh.y) + (ring.y - rh.y)) * 0.045))
            mass.style.transform = `translate3d(${(cx + recoilX).toFixed(1)}px, ${(cy + recoilY).toFixed(1)}px, 0)`
            const smallAt = `translate3d(${small.x.toFixed(1)}px, ${small.y.toFixed(1)}px, 0)`
            weave()
            smallEl.style.transform = smallAt
            if (smallInFront) smallFrontEl.style.transform = smallAt
            const ringAt = `translate3d(${ring.x.toFixed(1)}px, ${ring.y.toFixed(1)}px, 0)`
            ringEl.style.transform = ringAt
            if (!docked || flying) ringHaloEl.style.transform = ringAt
            if (!docked) {
                drawGuide(small, 0)
                drawGuide(ring, 1)
                attractorEl.style.transform = `translate3d(${attractor.x.toFixed(1)}px, ${attractor.y.toFixed(1)}px, 0)`
                attractorEl.style.opacity = env > 0.005 ? Math.min(0.9, env * 1.8).toFixed(2) : '0'
            }
            drawHud(updateText)
        }

        const readDockTarget = () => {
            if (!dockTargetDirty && !flying) return
            dockTargetRect = dockTargetEl?.getBoundingClientRect() ?? null
            dockTargetDirty = false
        }

        const readLayout = () => {
            if (!layoutPending) return
            heroRect = hero.getBoundingClientRect()
            if (portrait) {
                portraitBox.left = portrait.offsetLeft
                portraitBox.top = portrait.offsetTop
                portraitBox.width = portrait.offsetWidth
                portraitBox.height = portrait.offsetHeight
            }
            layoutPending = false
            layoutReady = true
            dockTargetDirty = true
            readDockTarget()
        }

        const layout = () => {
            if (!layoutReady || !heroRect) return
            layoutReady = false
            width = heroRect.width
            height = heroRect.height
            const wide = stage.matches
            const rawUnit = wide
                ? 0.78 * Math.min(width / 1920, height / 1080)
                : 0.7 * Math.min((width / 1920) * 2.1, height / 750)
            unit = Number.isFinite(rawUnit) && rawUnit > 0 ? rawUnit : 0
            massR = 104.5 * unit
            smallR = 41.9 * unit
            ringOut = 109.65 * unit
            portraitH = portraitBox.height
            headX = portraitBox.left + portraitBox.width / 2
            chinY = portraitBox.top + portraitH * CHIN
            // Right of the head on the stage, left of it when landscape, top-left on portrait phones and tablets.
            if (wide) cx = headX + portraitH * 0.455
            else cx = window.innerWidth >= window.innerHeight * 1.2 ? headX - portraitH * 0.52 : width * 0.3
            cy = wide ? height * 0.565 : Math.max(150, height * 0.2)
            const ringIn = 46.44 * unit

            small.homeR = 159.6 * unit
            small.coreMin = massR + smallR + 6 * unit
            small.reachMax = 900 * unit
            ring.homeR = 227 * unit
            ring.coreMin = massR + ringOut + 6 * unit
            ring.reachMax = 900 * unit

            svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
            svg.style.width = `${width}px`
            svg.style.height = `${height}px`
            front.setAttribute('viewBox', `0 0 ${width} ${height}`)
            mass.setAttribute('r', massR.toFixed(1))
            smallEl.setAttribute('r', smallR.toFixed(1))
            smallFrontEl.setAttribute('r', smallR.toFixed(1))
            ringEl.setAttribute('r', ((ringOut + ringIn) / 2).toFixed(1))
            ringEl.setAttribute('stroke-width', (ringOut - ringIn).toFixed(1))
            ringHaloEl.setAttribute('r', ((ringOut + ringIn) / 2).toFixed(1))
            ringHaloEl.setAttribute('stroke-width', (ringOut - ringIn + 20 * unit).toFixed(1))

            ;[small, ring].forEach(s => {
                if (!s.resting) return
                const h = home(s)
                s.x = h.x
                s.y = h.y
            })
            paint(0, false)

            if (docked && !flying) {
                dockTransform = dockedTransform()
                svg.style.transform = transformString(dockTransform)
            }
        }

        const frame = () => {
            layout()
            if (introPending && width > 0) {
                introPending = false
                const intro = (s: Satellite, offset: number, apo: number, peri: number) => {
                    s.resting = false
                    s.theta = s.homeA - offset
                    s.apo = apo
                    s.peri = peri
                    s.apoAng = s.theta
                }
                intro(small, 4.0, 1500 * unit, 500 * unit)
                intro(ring, 4.6, 1650 * unit, 600 * unit)
            }
            const now = performance.now()
            const dt = last ? Math.min(0.033, (now - last) / 1000) : 1 / 60
            last = now
            frameTick += 1
            const env = clickAt === null ? 0 : satelliteEnvelope((now - clickAt) / 1000)
            const dir = Math.atan2(attractor.y - cy, attractor.x - cx)
            const reach = Math.min(Math.hypot(attractor.x - cx, attractor.y - cy), reachLimit)

            let rest = dt
            while (rest > 1e-6) {
                const h = Math.min(rest, MAX_STEP)
                stepSatellite(small, h, env, dir, reach, unit, cx, cy)
                stepSatellite(ring, h, env, dir, reach, unit, cx, cy)
                ;[small, ring].forEach(s => {
                    if (s.resting) return
                    const dx = s.x - cx
                    const dy = s.y - cy
                    const d = Math.hypot(dx, dy)
                    if (d > 0 && d < s.coreMin) {
                        s.x = cx + dx * s.coreMin / d
                        s.y = cy + dy * s.coreMin / d
                    }
                })
                rest -= h
            }
            paint(env, frameTick % 4 === 0)

            if (!introDone && small.resting && ring.resting) {
                introDone = true
                updateHint()
            }
            if (small.resting && ring.resting && env === 0 && !flying) {
                stopLoop?.()
                stopLoop = null
                last = 0
            }
        }
        const readFrame = () => {
            readLayout()
            readDockTarget()
        }
        const heroJob: FrameJob = { read: readFrame, write: frame }

        const wake = () => {
            if (stopLoop || staticMode) return
            if (!inView && !docked && !flying) return
            last = 0
            stopLoop = addLoop(heroJob)
        }

        const pull = (x: number, y: number, limit = Infinity) => {
            attractor = { x, y }
            reachLimit = limit
            clickAt = performance.now()
            small.loops = 0
            ring.loops = 0
            wake()
        }

        let checkScroll = () => {}

        const cancelFlight = () => {
            if (!animation) return
            const anim = animation
            animation = null
            anim.onfinish = null
            anim.oncancel = null
            anim.cancel()
        }

        const land = (anim: Animation, final: () => void) => {
            animation = anim
            const done = () => {
                if (animation !== anim) return
                animation = null
                anim.onfinish = null
                anim.oncancel = null
                final()
                anim.cancel()
                flying = false
                flight = null
                root.classList.remove('glyph-flying')
                svg.classList.remove('is-flying')
                updateHint()
                checkScroll()
            }
            anim.onfinish = done
            anim.oncancel = done
        }

        const dock = () => {
            if (docked || flying || staticMode || !hasFinePointer || width < 768) return
            docked = true
            flying = true
            flight = 'dock'
            dockTargetDirty = true
            root.classList.add('glyph-flying')
            setSmallInFront(false)
            attractorEl.style.opacity = '0'
            updateHint()
            dockScrollY = viewY
            cancelFlight()
            svg.style.position = 'fixed'
            svg.style.top = `${-dockScrollY}px`
            svg.style.transform = transformString({ tx: 0, ty: 0, scale: 1 })
            small.resting = false
            ring.resting = false
            pull(cx - 420 * unit, cy - 320 * unit)

            window.clearTimeout(spinTimer)
            spinTimer = window.setTimeout(() => {
                // Spin-up stays behind the head; only the flight itself lifts above the header.
                svg.classList.add('is-flying')
                const from: Transform = { tx: 0, ty: 0, scale: 1 }
                const to = dockedTransform()
                const mid: Transform = {
                    scale: from.scale + (to.scale - from.scale) * 0.2,
                    tx: from.tx + (to.tx - from.tx) * 0.8,
                    ty: from.ty + (to.ty - from.ty) * 0.8
                }
                const anim = svg.animate([
                    { transform: transformString(from), offset: 0 },
                    { transform: transformString(mid), offset: 0.6 },
                    { transform: transformString(to), offset: 1 }
                ], { duration: FLIGHT_MS, easing: FLIGHT_EASE, fill: 'forwards' })
                land(anim, () => {
                    dockTransform = to
                    svg.style.transform = transformString(to)
                    svg.classList.add('is-docked')
                    root.classList.add('glyph-docked')
                })
            }, SPINUP_MS)
        }

        const abortDock = () => {
            window.clearTimeout(spinTimer)
            cancelFlight()
            docked = false
            flying = false
            flight = null
            svg.style.position = ''
            svg.style.top = ''
            svg.style.transform = ''
            svg.classList.remove('is-flying', 'is-docked')
            root.classList.remove('glyph-flying', 'glyph-docked')
            updateHint()
            small.resting = false
            ring.resting = false
            pull(cx + 320 * unit, cy + 220 * unit)
        }

        const undock = () => {
            if (!docked || flying) return
            window.clearTimeout(spinTimer)
            docked = false
            flying = true
            flight = 'undock'
            root.classList.remove('glyph-docked')
            root.classList.add('glyph-flying')
            svg.classList.remove('is-docked')
            svg.classList.add('is-flying')
            dockScrollY = viewY
            svg.style.top = `${-dockScrollY}px`
            const from = dockedTransform()
            const to: Transform = { tx: 0, ty: 0, scale: 1 }
            const mid: Transform = {
                scale: from.scale + (to.scale - from.scale) * 0.75,
                tx: from.tx + (to.tx - from.tx) * 0.3,
                ty: from.ty + (to.ty - from.ty) * 0.3
            }
            pull(cx + 320 * unit, cy + 220 * unit)
            cancelFlight()
            const anim = svg.animate([
                { transform: transformString(from), offset: 0 },
                { transform: transformString(mid), offset: 0.4 },
                { transform: transformString(to), offset: 1 }
            ], { duration: FLIGHT_MS, easing: FLIGHT_EASE, fill: 'forwards' })
            land(anim, () => {
                svg.style.transform = ''
                svg.style.position = ''
                svg.style.top = ''
            })
        }

        const settleDock = () => {
            window.clearTimeout(spinTimer)
            cancelFlight()
            docked = true
            flying = false
            flight = null
            dockScrollY = viewY
            setSmallInFront(false)
            attractorEl.style.opacity = '0'
            dockTransform = dockedTransform()
            svg.style.position = 'fixed'
            svg.style.top = `${-dockScrollY}px`
            svg.style.transform = transformString(dockTransform)
            svg.classList.remove('is-flying')
            svg.classList.add('is-docked')
            root.classList.remove('glyph-flying')
            root.classList.add('glyph-docked')
            updateHint()
            pull(cx - 420 * unit, cy - 320 * unit)
        }

        // The name dissolves letter by letter, right to left, while the portrait parallaxes on both desktop and mobile.
        let nameChars: HTMLSpanElement[] = []
        let nameSplit = false
        const ensureNameChars = () => {
            if (nameSplit || !nameRef.current) return
            nameSplit = true
            const existing = nameRef.current.querySelectorAll<HTMLSpanElement>('.dissolve')
            nameChars = existing.length ? Array.from(existing) : splitChars(nameRef.current, 'dissolve')
        }
        let wasScrolled = root.classList.contains('is-scrolled')
        let viewY = 0
        let viewW = window.innerWidth
        let viewH = window.innerHeight
        let lastP = -1
        let lastY = -1

        checkScroll = () => {
            const nextScrolled = viewY > DOCK_AT
            if (nextScrolled !== wasScrolled) {
                wasScrolled = nextScrolled
                root.classList.toggle('is-scrolled', nextScrolled)
                updateHint()
            }
            if (staticMode) return
            if (!hasFinePointer || width < 768) {
                if (docked || flying) abortDock()
                return
            }
            if (viewY > DOCK_AT) {
                if (flying && flight === 'undock') settleDock()
                else if (!docked && !flying) dock()
            } else if (viewY < UNDOCK_AT && docked) {
                if (flying) abortDock()
                else undock()
            }
        }

        const scrollJob: FrameJob = {
            read: () => {
                viewY = window.scrollY
                viewW = window.innerWidth
                viewH = window.innerHeight
                readDockTarget()
            },
            write: () => {
                if (!staticMode && !(viewY > viewH * 1.4 && lastY > viewH * 1.4)) {
                    if (viewY > 0) ensureNameChars()
                    const distance = Math.max(1, Math.min(viewW, viewH) * 0.7)
                    const p = clamp01(viewY / distance)
                    if (p !== lastP) {
                        lastP = p
                        const n = nameChars.length
                        const WINDOW = 9
                        const span = WINDOW / (n + WINDOW)
                        for (let i = 0; i < n; i++) {
                            const a = clamp01((p - (n - 1 - i) / (n + WINDOW)) / span)
                            const opacity = (1 - smoothstep(a)).toFixed(2)
                            if (nameChars[i].style.opacity !== opacity) nameChars[i].style.opacity = opacity
                        }
                        const proofFade = (1 - clamp01(p * 1.4)).toFixed(2)
                        if (proofRef.current && proofRef.current.style.opacity !== proofFade) proofRef.current.style.opacity = proofFade
                        const restFade = (1 - clamp01(p * 1.6)).toFixed(2)
                        if (heroFadeRef.current && heroFadeRef.current.style.opacity !== restFade) heroFadeRef.current.style.opacity = restFade
                        const tagFade = (1 - clamp01(p * 2)).toFixed(2)
                        if (taglineRef.current && taglineRef.current.style.opacity !== tagFade) taglineRef.current.style.opacity = tagFade
                    }
                    if (portrait && viewY !== lastY && (viewY < viewH * 1.3 || lastY < viewH * 1.3)) {
                        const q = clamp01(viewY / Math.max(1, viewH))
                        const clampedY = Math.min(viewY, viewH * 1.3)
                        portrait.style.transform = `translate3d(0, ${(clampedY * 0.62).toFixed(1)}px, 0) scale(${(1 + q * 0.16).toFixed(4)})`
                    }
                }
                lastY = viewY
                checkScroll()
            }
        }
        const onScroll = () => {
            cancelScroll?.()
            cancelScroll = requestFrame(scrollJob)
        }

        const clickJob: FrameJob = {
            read: () => {
                if (!pendingClick) return
                const rect = hero.getBoundingClientRect()
                clickPoint = {
                    x: pendingClick.x - rect.left - window.scrollX,
                    y: pendingClick.y - rect.top - window.scrollY
                }
                pendingClick = null
            },
            write: () => {
                if (!clickPoint) return
                if (staticMode || docked || flying || !inView) {
                    clickPoint = null
                    return
                }
                clicked = true
                updateHint()
                pull(clickPoint.x, clickPoint.y)
                clickPoint = null
            }
        }

        const onHeroClick = (event: MouseEvent) => {
            if (staticMode || docked || flying || !inView) return
            if ((event.target as HTMLElement).closest('a, button')) return
            pendingClick = { x: event.pageX, y: event.pageY }
            cancelClick?.()
            cancelClick = requestFrame(clickJob)
        }

        // Once docked, gravity follows the visitor: every click tugs the header mark via zero-layout CSS transforms.
        const onDocumentClick = (event: MouseEvent) => {
            if (staticMode || !docked || flying) return
            const t = dockTransform
            pull((event.clientX - t.tx) / t.scale, (event.clientY + dockScrollY - t.ty) / t.scale, 360 * unit)
        }

        const onSection = () => {
            if (staticMode || !docked || flying) return
            const angle = Math.random() * Math.PI * 2
            pull(cx + Math.cos(angle) * 300 * unit, cy + Math.sin(angle) * 300 * unit, 300 * unit)
        }

        const layoutJob: FrameJob = { read: readLayout, write: layout }
        const scheduleLayout = () => {
            cancelLayout?.()
            cancelLayout = requestFrame(layoutJob)
        }
        scheduleLayout()
        onScroll()
        if (!staticMode) wake()
        const hintTimer = staticMode ? 0 : window.setTimeout(() => {
            introDone = true
            updateHint()
        }, 2400)

        const offscreen = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting
            hero.classList.toggle('is-offscreen', !inView)
            if (!inView && !docked && !flying && stopLoop) {
                stopLoop()
                stopLoop = null
                last = 0
            } else if (inView && (!small.resting || !ring.resting)) {
                wake()
            }
            updateHint()
        })
        offscreen.observe(hero)

        const observer = new ResizeObserver(() => {
            layoutPending = true
            scheduleLayout()
        })
        observer.observe(hero)
        hero.addEventListener('click', onHeroClick)
        document.addEventListener('click', onDocumentClick)
        window.addEventListener('gravity:section', onSection)
        window.addEventListener('scroll', onScroll, { passive: true })

        return () => {
            observer.disconnect()
            offscreen.disconnect()
            hero.removeEventListener('click', onHeroClick)
            document.removeEventListener('click', onDocumentClick)
            window.removeEventListener('gravity:section', onSection)
            window.removeEventListener('scroll', onScroll)
            cancelScroll?.()
            cancelLayout?.()
            cancelClick?.()
            window.clearTimeout(hintTimer)
            window.clearTimeout(spinTimer)
            cancelFlight()
            stopLoop?.()
            stopLoop = null
            pendingClick = null
            clickPoint = null
            svg.style.position = ''
            svg.style.top = ''
            svg.style.transform = ''
            svg.classList.remove('is-flying', 'is-docked')
            root.classList.remove('glyph-flying', 'glyph-docked', 'hint-live')
            nameChars.forEach(char => { char.style.opacity = '' })
            if (proofRef.current) proofRef.current.style.opacity = ''
            if (heroFadeRef.current) heroFadeRef.current.style.opacity = ''
            if (taglineRef.current) taglineRef.current.style.opacity = ''
            if (portrait) portrait.style.transform = ''
        }
    }, [])

    return (
        <section
            id='top'
            data-tone='ink'
            ref={heroRef}
            className='relative flex min-h-[100svh] cursor-crosshair flex-col overflow-hidden bg-[radial-gradient(ellipse_70%_60%_at_50%_42%,var(--ink-line)_0%,var(--ink)_68%)]'
        >
            {/* Layers, back to front: name, planets, portrait, near-side dot, copy. */}
            <svg ref={svgRef} aria-hidden className='hero-glyph pointer-events-none absolute left-0 top-0 z-1 overflow-visible'>
                {[0, 1].map(index => (
                    <ellipse key={`guide-${index}`} ref={node => { guideRefs.current[index] = node }} className='glyph-guide' cx='0' cy='0' opacity='0' />
                ))}
                {[0, 1].map(index => (
                    <circle key={`focus-${index}`} ref={node => { focusRefs.current[index] = node }} className='glyph-focus' cx='0' cy='0' r='4' opacity='0' />
                ))}
                <circle ref={massRef} className='glyph-mass' cx='0' cy='0' />
                <circle ref={smallRef} className='glyph-small' cx='0' cy='0' />
                {/* An ink rim keeps the bone ring readable while it crosses the bone name. */}
                <circle ref={ringHaloRef} className='glyph-halo' cx='0' cy='0' />
                <circle ref={ringRef} className='glyph-ring' cx='0' cy='0' />
            </svg>

            <HeroPortrait className='hero-portrait pointer-events-none absolute right-[-12%] top-[4.5rem] z-2 h-[54svh] squat:h-[42svh] flat:right-[4%] flat:h-[calc(100svh-9rem)] stage:bottom-[4.25rem] stage:left-[calc(50%-32.25svh)] stage:right-auto stage:top-auto stage:h-[86svh]' />

            <svg ref={frontRef} aria-hidden className='pointer-events-none absolute inset-0 z-3 size-full [contain:layout_style]'>
                <circle ref={smallFrontRef} className='glyph-small' cx='0' cy='0' style={{ opacity: 0 }} />
                <circle ref={attractorRef} className='glyph-focus' cx='0' cy='0' r='7' style={{ opacity: 0 }} />
            </svg>

            <p
                ref={taglineRef}
                className='pointer-events-none absolute bottom-24 right-10 z-10 hidden text-right text-statement font-semibold leading-[1.2] text-ember stage:block'
            >
                <span className='block'>backend</span>{' '}
                <span className='block'>systems</span>{' '}
                <span className='block'>open source</span>
            </p>

            <div
                ref={hudRef}
                aria-hidden
                style={{ opacity: 0 }}
                className='hero-hud pointer-events-none absolute left-5 top-[calc(10.5rem+38vw)] z-10 text-data text-bone sm:left-10 squat:hidden flat:hidden stage:bottom-[calc(6rem+4.6*var(--text-statement))] stage:left-auto stage:right-10 stage:top-auto'
            >
                {['bg-bone', 'border-[3px] border-bone'].map((mark, index) => (
                    <p key={mark} className='flex items-center gap-2.5'>
                        <span className={cn('size-2.5 shrink-0 rounded-full', mark)} />
                        <span ref={node => { readoutRefs.current[index] = node }} className='whitespace-pre' />
                    </p>
                ))}
            </div>

            <div className='hero-lockup relative z-20 mt-auto flex cursor-auto flex-col gap-4 bg-[linear-gradient(to_top,var(--ink)_60%,transparent)] px-5 pb-24 pt-24 squat:pt-6 sm:px-10 md:max-w-[34rem] md:bg-none stage:static stage:z-auto stage:max-w-[25rem] stage:pt-0 xl:stage:max-w-[29rem]'>
                <h1 className='hero-name display whitespace-nowrap'>
                    <span ref={nameRef}>
                        <span className='hero-name-first'>Bennett</span>{' '}
                        <span className='hero-name-last'>Payoyo</span>
                    </span>
                </h1>
                <p ref={proofRef} className='z-20 text-body text-muted-ink'>
                    {proof}
                </p>
                <div ref={heroFadeRef} className='hero-fade z-20 flex flex-col gap-4'>
                    <p className='flex items-center gap-2.5 text-small text-bone'>
                        <span className='pulse-dot size-2 shrink-0 rounded-full bg-ember' />
                        Open to internships and freelance work
                    </p>
                    <div className='mt-2 flex flex-wrap items-center gap-3'>
                        <a
                            href='#work'
                            className='group inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3.5 font-semibold text-ink transition-[background-color,translate,scale] duration-[160ms] ease-[var(--ease-out)] hover:-translate-y-0.5 hover:bg-ember-hot active:scale-[0.97]'
                        >
                            See the work
                            <ArrowRight className='size-4 transition-transform duration-300 group-hover:translate-x-0.5' aria-hidden />
                        </a>
                        <a
                            href='#contact'
                            className='inline-flex items-center rounded-full border border-bone/35 px-6 py-3.5 font-semibold transition-[background-color,border-color,color,scale] duration-[160ms] ease-[var(--ease-out)] hover:border-bone hover:bg-bone hover:text-ink active:scale-[0.97]'
                        >
                            Get in touch
                        </a>
                    </div>
                </div>
            </div>

            <p className='hero-tap-hint pointer-events-none absolute left-5 top-[calc(10.5rem+38vw)] z-10 text-small text-muted-ink sm:left-10 squat:hidden flat:hidden pointer-fine:hidden stage:hidden'>
                tap anywhere to pull
            </p>
        </section>
    )
}
