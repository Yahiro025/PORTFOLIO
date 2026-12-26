import { clamp01, normAngle, smoothstep } from './motion'

// Pure kernel for the satellite, orbit, flood, focus, clock, capture, center, and story math.
// DOM and React stay in the components; everything here is deterministic and testable.
// The kernel is imported directly by node --test, whose narrow resolve hook maps ./motion to ./motion.ts.

const WORLD = 1e9
const EPSILON = 1e-9

const finite = (value: number, fallback = 0): number => Number.isFinite(value) ? value : fallback

const bounded = (value: number, limit = WORLD): number => Math.max(-limit, Math.min(limit, finite(value)))

export interface Guide {
    cx: number
    cy: number
    rx: number
    ry: number
    rot: number
    opacity: number
    fx: number
    fy: number
}

export interface Satellite {
    homeR: number
    homeA: number
    apoOffset: number
    reachMax: number
    coreMin: number
    theta: number
    vel: number
    apo: number
    peri: number
    apoAng: number
    resting: boolean
    loops: number
    active: number
    gate: number
    accel: number
    x: number
    y: number
    guide: Guide | null
}

// Orbit feel: seconds, radians, and design units (unit, rescaled per viewport).
const OMEGA = (2 * Math.PI) / 1.3
const RAMP_SEC = 0.5
const RADIAL_POW = 1.25
const DECAY_POW = 2.2
const SPEED_FLOOR = 0.35
const MIN_LOOPS = 2.2
const TAU_SHAPE = 0.35
const SHAPE_RATE = 700
const TAU_ANGLE = 0.5
const HOME_E = 0.1
const HOME_ANGLE = 1.2
const SPRING_K = 160
const SPRING_D = 16
const GATE_SEC = 0.5
const WAKE = 0.05
const ENV_HOLD = 0.9
const ENV_RELEASE = 1.8

// The click envelope: hold, then release with a smoothstep tail.
export const satelliteEnvelope = (elapsed: number, hold = ENV_HOLD, release = ENV_RELEASE): number => {
    const holdFor = Math.max(0, finite(hold))
    const releaseFor = Math.max(EPSILON, finite(release))
    const t = Math.max(0, finite(elapsed, Number.POSITIVE_INFINITY))
    if (t <= holdFor) return 1
    const u = (t - holdFor) / releaseFor

    return u >= 1 ? 0 : clamp01(1 - smoothstep(u))
}

// One Kepler-like step: the orbit stretches toward the attractor, loops, then springs home.
export const stepSatellite = (s: Satellite, dt: number, env: number, dirTo: number, reachTo: number, unit: number, cx: number, cy: number): Satellite => {
    // Recover from any non-finite state before the no-op checks, so one bad frame cannot poison the orbit.
    s.homeR = Math.max(0, bounded(s.homeR))
    s.homeA = normAngle(finite(s.homeA))
    s.apoOffset = normAngle(finite(s.apoOffset))
    s.reachMax = Math.max(0, bounded(s.reachMax))
    s.coreMin = Math.max(0, bounded(s.coreMin))
    s.theta = normAngle(finite(s.theta))
    s.vel = bounded(s.vel)
    s.apo = Math.max(0, bounded(s.apo))
    s.peri = Math.max(0, bounded(s.peri))
    s.apoAng = normAngle(finite(s.apoAng))
    s.resting = s.resting === true
    s.loops = Math.max(0, bounded(s.loops))
    s.active = Math.max(0, bounded(s.active))
    s.gate = Math.max(0, bounded(s.gate))
    s.accel = bounded(s.accel)
    s.x = bounded(s.x)
    s.y = bounded(s.y)
    const guide: Guide | null = s.guide
    if (guide) {
        if (typeof guide === 'object') {
            guide.cx = finite(guide.cx)
            guide.cy = finite(guide.cy)
            guide.rx = Math.max(0, finite(guide.rx))
            guide.ry = Math.max(0, finite(guide.ry))
            guide.rot = finite(guide.rot)
            guide.opacity = clamp01(guide.opacity)
            guide.fx = finite(guide.fx)
            guide.fy = finite(guide.fy)
        } else {
            s.guide = null
        }
    }

    const step = Math.min(1, Math.max(0, finite(dt)))
    if (step === 0) return s

    const envelope = clamp01(finite(env))
    const reach = Math.max(0, bounded(reachTo))
    const direction = normAngle(finite(dirTo))
    const scale = Math.max(EPSILON, Math.abs(bounded(unit)))
    const centerX = bounded(cx)
    const centerY = bounded(cy)

    if (s.resting && envelope < WAKE) return s
    if (s.resting) {
        s.loops = 0
        s.active = 0
        s.gate = 0
    }
    s.resting = false
    s.active = Math.min(WORLD, s.active + step)

    const targetPeri = Math.max(0, s.homeR - envelope * Math.max(0, s.homeR - s.coreMin))
    const targetApo = targetPeri + envelope * Math.min(reach, s.reachMax)
    const mix = clamp01(envelope / (WAKE * 4))
    const targetApoAng = normAngle(s.theta + normAngle(direction + s.apoOffset - s.theta) * mix)

    const kShape = 1 - Math.exp(-step / TAU_SHAPE)
    const cap = Math.max(EPSILON, SHAPE_RATE * scale * step)
    const soft = (delta: number): number => cap * Math.tanh(delta / cap)
    s.apo = Math.max(0, bounded(s.apo + soft((targetApo - s.apo) * kShape)))
    s.peri = Math.max(0, bounded(s.peri + soft((targetPeri - s.peri) * kShape)))
    s.apoAng = normAngle(s.apoAng + normAngle(targetApoAng - s.apoAng) * (1 - Math.exp(-step / TAU_ANGLE)))

    const semiMajor = Math.min(WORLD, s.apo / 2 + s.peri / 2)
    const semiSum = s.apo / 2 + s.peri / 2
    const eccentricity = semiSum > 0
        ? Math.min(0.999999, Math.abs((s.apo / 2 - s.peri / 2) / semiSum))
        : 0
    const denominator = Math.max(1e-6, 1 - eccentricity * Math.cos(s.theta - s.apoAng))
    let radius = semiMajor * (1 - eccentricity * eccentricity) / denominator
    radius = Math.min(WORLD, Math.max(0, finite(radius)))
    radius = Math.max(s.coreMin, radius)

    const ramp = smoothstep(clamp01(s.active / RAMP_SEC))
    const decel = 1 - (1 - SPEED_FLOOR) * Math.pow(clamp01(s.loops / MIN_LOOPS), DECAY_POW)
    const ratio = Math.min(WORLD, s.homeR / Math.max(radius, EPSILON))
    const kepler = OMEGA * ramp * decel * Math.pow(ratio, RADIAL_POW)
    const err = normAngle(s.theta - s.homeA)
    s.gate = s.loops >= MIN_LOOPS ? Math.min(WORLD, s.gate + step) : 0
    const homing = clamp01(1 - eccentricity / HOME_E) * clamp01(1 - Math.abs(err) / HOME_ANGLE) * clamp01(s.gate / GATE_SEC)
    const accel = (kepler - s.vel) * 40 * (1 - homing) + (-SPRING_K * err - SPRING_D * s.vel) * homing

    s.accel = bounded(accel)
    s.vel = bounded(s.vel + s.accel * step)
    s.theta = normAngle(s.theta + s.vel * step)
    s.loops = Math.min(WORLD, s.loops + Math.abs(s.vel) * step / (Math.PI * 2))

    const finalDenominator = Math.max(1e-6, 1 - eccentricity * Math.cos(s.theta - s.apoAng))
    const finalRadius = Math.max(s.coreMin, Math.min(WORLD, finite(semiMajor * (1 - eccentricity * eccentricity) / finalDenominator)))
    s.x = finite(centerX + finalRadius * Math.cos(s.theta))
    s.y = finite(centerY + finalRadius * Math.sin(s.theta))
    s.guide = eccentricity > 0.01
        ? {
            cx: finite(centerX + semiMajor * eccentricity * Math.cos(s.apoAng)),
            cy: finite(centerY + semiMajor * eccentricity * Math.sin(s.apoAng)),
            rx: semiMajor,
            ry: semiMajor * Math.sqrt(Math.max(0, 1 - eccentricity * eccentricity)),
            rot: s.apoAng * 180 / Math.PI,
            opacity: Math.min(0.9, Math.max(0, eccentricity * 2.2)),
            fx: finite(centerX + Math.min(WORLD, s.apo - s.peri) * Math.cos(s.apoAng)),
            fy: finite(centerY + Math.min(WORLD, s.apo - s.peri) * Math.sin(s.apoAng))
        }
        : null

    if (
        homing > 0.999 && Math.abs(err) < 0.01 && Math.abs(s.vel) < 0.05 &&
        Math.abs(s.apo - s.homeR) < 5 * scale && Math.abs(s.peri - s.homeR) < 5 * scale && envelope < WAKE
    ) {
        s.resting = true
        s.vel = 0
        s.guide = null
    }

    return s
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5))

// Evenly spread points on the unit sphere.
export const fibonacciDirs = (count: number): [number, number, number][] => {
    const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
    if (n === 0) return []
    if (n === 1) return [[0, 0, 1]]

    return Array.from({ length: n }, (_, i) => {
        const y = 1 - (i / (n - 1)) * 2
        const radius = Math.sqrt(Math.max(0, 1 - y * y))
        const theta = GOLDEN * i

        return [Math.cos(theta) * radius, y, Math.sin(theta) * radius]
    })
}

export interface OrbitProjection {
    sx: number
    sy: number
    scale: number
    z: number
    inFront: boolean
    depth: number
}

// Projects a sphere direction through Y then X rotation and the stage perspective into screen space.
export const projectOrbitCard = (
    dir: readonly [number, number, number],
    radius: number,
    rotX: number,
    rotY: number,
    perspective: number,
    vw: number,
    vh: number
): OrbitProjection => {
    const r = Math.max(0, bounded(radius))
    const px = bounded(bounded(dir[0]) * r)
    const py = bounded(bounded(dir[1]) * r)
    const pz = bounded(bounded(dir[2]) * r)
    const ry = normAngle(finite(rotY) * Math.PI / 180)
    const rx = normAngle(finite(rotX) * Math.PI / 180)
    const cosY = Math.cos(ry)
    const sinY = Math.sin(ry)
    const cosX = Math.cos(rx)
    const sinX = Math.sin(rx)
    const x = bounded(px * cosY + pz * sinY)
    const z1 = bounded(-px * sinY + pz * cosY)
    const y = bounded(py * cosX - z1 * sinX)
    const z = bounded(py * sinX + z1 * cosX)
    const p = Math.min(WORLD, Math.max(EPSILON, finite(perspective, 1)))
    const scale = finite(p / Math.max(EPSILON, p - z), 1)
    const width = Math.max(0, bounded(vw))
    const height = Math.max(0, bounded(vh))

    return {
        sx: finite(width / 2 + x * scale, width / 2),
        sy: finite(height / 2 + y * scale, height / 2),
        scale,
        z,
        inFront: z > 0,
        depth: clamp01((z / Math.max(1, r) + 1) / 2)
    }
}

export interface HitCard {
    cx: number
    cy: number
    w: number
    h: number
    z: number
    inFront: boolean
}

// O(k) topmost front-card hit test: one pass, no sort, no DOM, no allocations.
export const hitTestCards = (cards: readonly HitCard[], x: number, y: number): number | null => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    let best: number | null = null
    let bestZ = -Infinity
    for (let index = 0; index < cards.length; index++) {
        const card = cards[index]
        if (!card || !card.inFront) continue
        const { cx, cy, w, h, z } = card
        if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(z)) continue
        if (!(w > 0) || !(h > 0)) continue
        if (Math.abs(x - cx) > w / 2 || Math.abs(y - cy) > h / 2) continue
        if (z >= bestZ) {
            bestZ = z
            best = index
        }
    }

    return best
}

// The flood's top edge, as a hand-tuned jelly curve.
export const curveAt = (t: number): number => {
    const time = finite(t)
    if (time <= 0 || time >= 1.3) return 0
    if (time < 0.3) {
        const u = time / 0.3

        return -140 * (1 - (1 - u) * (1 - u))
    }
    if (time < 0.85) return -140 + 140 * ((time - 0.3) / 0.55)
    if (time < 1.02) return 22 * ((time - 0.85) / 0.17)
    if (time < 1.18) return 22 - 34 * ((time - 1.02) / 0.16)

    return -12 + 12 * ((time - 1.18) / 0.12)
}

const EMBER: [number, number, number] = [255, 91, 46]
const byte = (value: number): number => Math.max(0, Math.min(255, Math.round(finite(value))))

export const hexToRgb = (value: string): [number, number, number] => {
    const input = typeof value === 'string' ? value.trim() : ''
    const rgb = input.match(/(-?(?:\d+\.?\d*|\.\d+))\s*[,\s]\s*(-?(?:\d+\.?\d*|\.\d+))\s*[,\s]\s*(-?(?:\d+\.?\d*|\.\d+))/)
    if (rgb) return [byte(Number(rgb[1])), byte(Number(rgb[2])), byte(Number(rgb[3]))]

    const hex = input.replace(/^#/, '')
    if (/^[0-9a-f]{3}$/i.test(hex)) {
        return [parseInt(hex[0] + hex[0], 16), parseInt(hex[1] + hex[1], 16), parseInt(hex[2] + hex[2], 16)]
    }
    if (/^[0-9a-f]{6}$/i.test(hex)) {
        return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]
    }

    return [EMBER[0], EMBER[1], EMBER[2]]
}

export const FLOOD_MASK = {
    start: 0.14,
    done: 0.44,
    minRadius: 78,
    flashStart: 0.52,
    flashPeak: 0.72,
    flashGrow: 0.55,
    explodeStart: 0.8,
    overshoot: 1.7
} as const

export const floodProgress = (raw: number): number =>
    clamp01((raw - FLOOD_MASK.start) / (FLOOD_MASK.done - FLOOD_MASK.start))

export const floodCollapse = (raw: number): number =>
    clamp01((raw - FLOOD_MASK.explodeStart) / (1 - FLOOD_MASK.explodeStart))

export const floodRadius = (progress: number, collapse: number, maxRadius: number): number => {
    const p = clamp01(progress)
    const col = clamp01(collapse)
    const maximum = Math.max(0, finite(maxRadius))
    let r = maximum + (FLOOD_MASK.minRadius - maximum) * p
    if (col > 0) {
        if (col < FLOOD_MASK.flashPeak) {
            const up = clamp01((col - FLOOD_MASK.flashStart) / (FLOOD_MASK.flashPeak - FLOOD_MASK.flashStart))
            r = FLOOD_MASK.minRadius * (1 + FLOOD_MASK.flashGrow * Math.sin(up * Math.PI / 2))
        } else if (col < FLOOD_MASK.explodeStart) {
            const down = clamp01((col - FLOOD_MASK.flashPeak) / (FLOOD_MASK.explodeStart - FLOOD_MASK.flashPeak))
            r = FLOOD_MASK.minRadius * (1 + FLOOD_MASK.flashGrow) * Math.pow(1 - down, 2.6)
        } else {
            const out = clamp01((col - FLOOD_MASK.explodeStart) / (1 - FLOOD_MASK.explodeStart))
            r = maximum * FLOOD_MASK.overshoot * (1 - Math.pow(1 - out, 3))
        }
    }

    return Math.max(0, finite(r))
}

export const floodRgb = (collapse: number, accent: readonly [number, number, number], bone: readonly [number, number, number] = [238, 235, 228]): [number, number, number] => {
    const col = clamp01(collapse)
    const white = clamp01((col - FLOOD_MASK.flashStart) / (FLOOD_MASK.flashPeak - FLOOD_MASK.flashStart))
    let rgb = [0, 1, 2].map(index => finite(accent[index]) + (255 - finite(accent[index])) * white)
    if (col > FLOOD_MASK.flashPeak) {
        const toBone = clamp01((col - FLOOD_MASK.flashPeak) / (FLOOD_MASK.explodeStart - FLOOD_MASK.flashPeak))
        rgb = rgb.map((channel, index) => channel + (finite(bone[index]) - channel) * toBone)
    }

    return [byte(rgb[0]), byte(rgb[1]), byte(rgb[2])]
}

export type FocusPhase = 'closed' | 'opening' | 'open' | 'closing'

export interface FocusState {
    session: number
    index: number | null
    phase: FocusPhase
}

export type FocusEvent =
    | { type: 'open'; index: number }
    | { type: 'close' }
    | { type: 'finish'; session: number }
    | { type: 'cancel' }
    | { type: 'leave' }

export const initialFocusState: FocusState = { session: 0, index: null, phase: 'closed' }

export const focusReducer = (state: FocusState, event: FocusEvent): FocusState => {
    switch (event.type) {
        case 'open':
            return { session: state.session + 1, index: event.index, phase: 'opening' }
        case 'close':
            if (state.index === null || state.phase === 'closing') return state

            return { ...state, phase: 'closing' }
        case 'finish':
            if (event.session !== state.session) return state
            if (state.phase === 'opening') return { ...state, phase: 'open' }
            if (state.phase === 'closing') return { session: state.session, index: null, phase: 'closed' }

            return state
        case 'cancel':
            if (state.phase === 'closed') return state

            return { session: state.session, index: null, phase: 'closed' }
        case 'leave':
            if (state.phase !== 'opening') return state

            return { session: state.session, index: null, phase: 'closed' }
        default:
            return state
    }
}

export type CenterEvent = { type: 'toggle' } | { type: 'cta' } | { type: 'escape' } | { type: 'outside' }

export const centerReducer = (open: boolean, event: CenterEvent): boolean => {
    switch (event.type) {
        case 'toggle':
            return !open
        case 'cta':
        case 'escape':
        case 'outside':
            return false
        default:
            return open
    }
}

export const ORB_PATH = { startY: 0.55, apexY: 0.28, apexAt: 0.62 } as const

export const orbPath = (g: number): number => {
    const t = clamp01(finite(g))
    if (t <= ORB_PATH.apexAt) {
        const a = t / ORB_PATH.apexAt

        return ORB_PATH.startY - (ORB_PATH.startY + ORB_PATH.apexY) * (1 - Math.pow(1 - a, 2))
    }
    const b = (t - ORB_PATH.apexAt) / (1 - ORB_PATH.apexAt)

    return -ORB_PATH.apexY * (1 - (b < 0.5 ? 2 * b * b : 1 - Math.pow(-2 * b + 2, 2) / 2))
}

// Radius of the horizon arc that spans viewportWidth with the given sagitta.
export const horizonArcRadius = (depth: number, viewportWidth: number): number => {
    const width = Math.min(WORLD, Math.max(0, finite(viewportWidth)))
    const sagitta = Math.min(WORLD, Math.max(0, finite(depth)))
    if (sagitta <= 0) return 0
    const radius = (width * width / 4 + sagitta * sagitta) / (2 * sagitta)

    return Number.isFinite(radius) ? Math.max(0, radius) : WORLD
}

export interface VirtualClockState {
    clock: number
    lastTime: number
}

// First-call state: lastTime is unset until advanceVirtualClock initializes it.
export const createVirtualClock = (): VirtualClockState => ({ clock: 0, lastTime: Number.NaN })

// Mutates and returns the caller-owned state (like stepSatellite): the first call initializes
// lastTime, later calls add the real delta clamped to maxStepMs. No uptime cap.
export const advanceVirtualClock = (state: VirtualClockState, nowMs: number, maxStepMs = 48): VirtualClockState => {
    const maxStep = Math.max(0, Number.isFinite(maxStepMs) ? maxStepMs : 48)
    const priorClock = Number.isFinite(state.clock) ? state.clock : 0
    const priorLast = Number.isFinite(state.lastTime) ? state.lastTime : null
    state.clock = priorClock
    if (!Number.isFinite(nowMs)) return state
    if (priorLast === null) {
        state.lastTime = nowMs
        return state
    }
    const dt = Math.min(maxStep, Math.max(0, nowMs - priorLast))
    state.clock = priorClock + dt
    state.lastTime = nowMs

    return state
}

export const CAPTURE = { capturePx: 130, releasePx: 210, holdMs: 320 } as const

export interface CaptureState {
    captured: boolean
    releaseMs: number
}

export interface CaptureOptions {
    capturePx?: number
    releasePx?: number
    holdMs?: number
}

const option = (value: number | undefined, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback

// Effects-facing capture hysteresis. `nearest` says a candidate well exists; `dist` is that
// nearest well's distance for new capture; `currentDist` is the distance to the already-captured
// well and drives release. A valid new capture wins; currentDist <= releasePx cancels release.
export const stepCapture = (
    state: CaptureState,
    nearest: boolean,
    dist: number,
    currentDist: number,
    dtMs = 0,
    options: CaptureOptions = {}
): CaptureState => {
    const capturePx = option(options.capturePx, CAPTURE.capturePx)
    const releasePx = option(options.releasePx, CAPTURE.releasePx)
    const holdMs = option(options.holdMs, CAPTURE.holdMs)
    const elapsed = Math.max(0, finite(dtMs))
    const held = Math.max(0, finite(state.releaseMs))

    if (nearest === true && Number.isFinite(dist) && dist <= capturePx) return { captured: true, releaseMs: 0 }
    if (!state.captured) return { captured: false, releaseMs: 0 }
    if (!(currentDist > releasePx)) return { captured: true, releaseMs: 0 }
    const next = held + elapsed

    return next >= holdMs ? { captured: false, releaseMs: 0 } : { captured: true, releaseMs: next }
}

export interface WindowDiff {
    add: number[]
    remove: number[]
}

const clampWindow = (lo: number, hi: number, length: number): [number, number] => {
    const max = Math.max(0, Math.floor(Number.isFinite(length) ? length : 0))
    const low = Math.max(0, Number.isFinite(lo) ? Math.ceil(lo) : lo === Infinity ? max : 0)
    const high = Math.min(max - 1, Number.isFinite(hi) ? Math.floor(hi) : hi === Infinity ? max - 1 : -1)

    return low > high ? [0, -1] : [low, high]
}

// Exact set difference between two inclusive windows clamped to [0, length - 1].
export const computeWindowDiff = (prevLo: number, prevHi: number, nextLo: number, nextHi: number, length: number): WindowDiff => {
    const [beforeLo, beforeHi] = clampWindow(prevLo, prevHi, length)
    const [afterLo, afterHi] = clampWindow(nextLo, nextHi, length)
    const add: number[] = []
    const remove: number[] = []
    for (let i = beforeLo; i <= beforeHi; i++) if (i < afterLo || i > afterHi) remove.push(i)
    for (let i = afterLo; i <= afterHi; i++) if (i < beforeLo || i > beforeHi) add.push(i)

    return { add, remove }
}

// Differential angular gain for user spin impulses: inner tracks whip faster than outer tracks.
export const keplerShear = (radius: number, referenceRadius = 240): number => {
    const r = Math.max(80, Math.abs(bounded(radius || referenceRadius)))
    const ref = Math.max(80, Math.abs(bounded(referenceRadius || 240)))

    return Math.max(0.58, Math.min(1.55, Math.pow(ref / r, 0.55)))
}

export interface StageExcludeBox {
    left: number
    top: number
    right: number
    bottom: number
}

// Returns the nearest visible orbital angle when a row-hovered body is occluded or off-stage, or null if already clear.
export const stageTargetAngle = (
    angle: number,
    radiusPx: number,
    cx: number,
    cy: number,
    width: number,
    height: number,
    veilX: number,
    margin = 64,
    exclude?: StageExcludeBox | null,
    preferredY?: number | null
): number | null => {
    const r = Math.max(0, bounded(radiusPx))
    const w = Math.max(0, bounded(width))
    const h = Math.max(0, bounded(height))
    if (r <= EPSILON || w <= 0 || h <= 0) return null

    const centerX = bounded(cx)
    const centerY = bounded(cy)
    const pad = Math.max(0, Math.min(bounded(margin), Math.min(w, h) * 0.45))
    const rightLimit = Math.max(pad + 1, Math.min(w - pad, bounded(veilX, w - pad)))
    const current = normAngle(finite(angle))
    const prefY = typeof preferredY === 'number' && Number.isFinite(preferredY) ? bounded(preferredY) : null

    const clearance = (a: number): number => {
        const x = centerX + Math.cos(a) * r
        const y = centerY + Math.sin(a) * r
        let edge = Math.min(x - pad, rightLimit - x, y - pad, h - pad - y)
        if (exclude) {
            const outLeft = exclude.left - x
            const outRight = x - exclude.right
            const outTop = exclude.top - y
            const outBottom = y - exclude.bottom
            const boxClear = Math.max(outLeft, outRight, outTop, outBottom)
            edge = Math.min(edge, boxClear)
        }

        return edge
    }

    if (clearance(current) >= 0) return null

    let bestInside: number | null = null
    let bestScore = Infinity
    let bestFallback = current
    let bestClearance = -Infinity
    const SAMPLES = 36
    for (let i = 0; i < SAMPLES; i++) {
        const candidate = normAngle((i / SAMPLES) * Math.PI * 2 - Math.PI)
        const c = clearance(candidate)
        const angDist = Math.abs(normAngle(candidate - current))
        const cyPos = centerY + Math.sin(candidate) * r
        const yPenalty = prefY !== null ? (Math.abs(cyPos - prefY) / Math.max(120, h)) * 3.2 : 0
        const score = angDist + yPenalty
        if (c >= 0 && score < bestScore) {
            bestScore = score
            bestInside = candidate
        }
        if (c > bestClearance) {
            bestClearance = c
            bestFallback = candidate
        }
    }

    return bestInside ?? bestFallback
}

export interface OrreryBodyState {
    radius: number
    duration: number
    angle: number
    omega: number
    pullX: number
    pullY: number
    waveOffset: number
    moonDuration: number
    moonAngle: number
    x: number
    y: number
}

export interface OrreryStepInput {
    dt: number
    scale: number
    cx: number
    cy: number
    spinVel: number
    lockMode: 'none' | 'direct' | 'row'
    slewTarget: number | null
    pointerX: number | null
    pointerY: number | null
    waveRadius: number
    waveStrength: number
}

// Advances one constellation planet (keplerian spin shear, lock time-dilation, stage slew, shockwave, and cursor pull).
export const stepOrreryBody = (body: OrreryBodyState, input: OrreryStepInput): OrreryBodyState => {
    body.radius = Math.max(0, bounded(body.radius))
    body.duration = Math.max(0, bounded(body.duration))
    body.angle = normAngle(finite(body.angle))
    body.omega = bounded(body.omega, 40)
    body.pullX = bounded(body.pullX, 120)
    body.pullY = bounded(body.pullY, 120)
    body.waveOffset = bounded(body.waveOffset, 80)
    body.moonDuration = Math.max(0, bounded(body.moonDuration))
    body.moonAngle = normAngle(finite(body.moonAngle))

    const step = Math.min(0.1, Math.max(0, finite(input.dt)))
    const scale = Math.max(0, bounded(input.scale, 20))
    const centerX = bounded(input.cx)
    const centerY = bounded(input.cy)
    const spin = bounded(input.spinVel, 25)
    const baseOmega = body.duration > EPSILON ? (Math.PI * 2) / body.duration : 0
    const dilation = input.lockMode === 'direct' ? 0.06 : input.lockMode === 'row' ? 0.2 : 1
    const shear = keplerShear(body.radius)

    let omega = baseOmega * dilation + spin * shear * (input.lockMode === 'direct' ? 0.25 : 1)
    if (input.lockMode === 'row' && input.slewTarget !== null && Number.isFinite(input.slewTarget)) {
        const diff = normAngle(input.slewTarget - body.angle)
        omega = Math.max(-4.8, Math.min(4.8, diff * 5.2))
    }
    body.omega = bounded(omega, 30)

    if (step > 0) {
        body.angle = normAngle(body.angle + body.omega * step)
        if (body.moonDuration > EPSILON) {
            const moonOmega = (Math.PI * 2) / body.moonDuration * (input.lockMode === 'direct' ? 0.35 : 1) + spin * 0.8
            body.moonAngle = normAngle(body.moonAngle + moonOmega * step)
        }
    }

    const rPx = body.radius * scale
    const waveBand = Math.max(24, 56 * Math.max(0.4, scale))
    const waveStrength = Math.max(0, bounded(input.waveStrength, 40))
    const waveDist = rPx - bounded(input.waveRadius)
    const waveTarget = waveStrength > 0
        ? waveStrength * Math.exp(-(waveDist * waveDist) / (waveBand * waveBand))
        : 0
    const kWave = step > 0 ? 1 - Math.exp(-step * 14) : 0
    body.waveOffset = bounded(body.waveOffset + (waveTarget - body.waveOffset) * kWave, 60)

    const effR = Math.max(0, rPx + body.waveOffset)
    const bx = centerX + Math.cos(body.angle) * effR
    const by = centerY + Math.sin(body.angle) * effR

    let targetPullX = 0
    let targetPullY = 0
    if (input.pointerX !== null && input.pointerY !== null && Number.isFinite(input.pointerX) && Number.isFinite(input.pointerY)) {
        const dx = bounded(input.pointerX) - bx
        const dy = bounded(input.pointerY) - by
        const dist = Math.hypot(dx, dy)
        const wellR = Math.max(70, 185 * Math.max(0.5, scale))
        if (dist > EPSILON && dist < wellR) {
            const u = 1 - dist / wellR
            const maxPull = (input.lockMode !== 'none' ? 22 : 16) * Math.max(0.5, scale)
            const pullMag = Math.min(dist * 0.42, maxPull * u * u)
            targetPullX = (dx / dist) * pullMag
            targetPullY = (dy / dist) * pullMag
        }
    }
    const kPull = step > 0 ? 1 - Math.exp(-step * 12) : 0
    body.pullX = bounded(body.pullX + (targetPullX - body.pullX) * kPull, 80)
    body.pullY = bounded(body.pullY + (targetPullY - body.pullY) * kPull, 80)
    body.x = finite(bx + body.pullX, centerX)
    body.y = finite(by + body.pullY, centerY)

    return body
}

// Prograde curved orbital-insertion trajectory between headline period and guest orbit.
export const ballisticCapturePoint = (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    centerX: number,
    centerY: number,
    progress: number
): { x: number; y: number } => {
    const x0 = bounded(fromX)
    const y0 = bounded(fromY)
    const x1 = bounded(toX)
    const y1 = bounded(toY)
    const t = clamp01(finite(progress))
    if (t <= 0) return { x: x0, y: y0 }
    if (t >= 1) return { x: x1, y: y1 }

    const cx = bounded(centerX)
    const cy = bounded(centerY)
    const e = 1 - Math.pow(1 - t, 3)
    const dx = x1 - x0
    const dy = y1 - y0
    const chord = Math.hypot(dx, dy)
    if (chord <= EPSILON) return { x: x1, y: y1 }

    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    // Normal candidates perpendicular to the chord; pick the one bending around the gravity center cleanly.
    const nx = -dy / chord
    const ny = dx / chord
    const bend = Math.min(220, chord * 0.32)
    const awaySign = (mx - cx) * nx + (my - cy) * ny >= 0 ? 1 : -1
    const ctrlX = mx + nx * bend * awaySign
    const ctrlY = my + ny * bend * awaySign
    const inv = 1 - e

    return {
        x: finite(inv * inv * x0 + 2 * inv * e * ctrlX + e * e * x1, x1),
        y: finite(inv * inv * y0 + 2 * inv * e * ctrlY + e * e * y1, y1)
    }
}
