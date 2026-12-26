import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

import { array, ascii, float, forAll, int, oneOf, record } from './prop.test-helper.mjs'

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === './motion' && context.parentURL?.endsWith('/physics.ts')) return nextResolve('./motion.ts', context)

        return nextResolve(specifier, context)
    }
})

const {
    advanceVirtualClock,
    CAPTURE,
    centerReducer,
    computeWindowDiff,
    createVirtualClock,
    curveAt,
    fibonacciDirs,
    FLOOD_MASK,
    floodCollapse,
    floodProgress,
    floodRadius,
    floodRgb,
    focusReducer,
    hexToRgb,
    hitTestCards,
    horizonArcRadius,
    initialFocusState,
    keplerShear,
    orbPath,
    ORB_PATH,
    projectOrbitCard,
    satelliteEnvelope,
    stageTargetAngle,
    stepCapture,
    stepOrreryBody,
    stepSatellite,
    ballisticCapturePoint
} = await import('./physics.ts')

const approx = (actual, expected, tolerance = 1e-9, message = '') => {
    assert.ok(
        Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
        `${message} expected ${expected} +/- ${tolerance}, got ${actual}`
    )
}

const assertFinite = (value, label) => {
    assert.ok(Number.isFinite(value), `${label} must be finite, got ${value}`)
}

const SATELLITE_FIELDS = [
    'homeR', 'homeA', 'apoOffset', 'reachMax', 'coreMin', 'theta', 'vel', 'apo', 'peri',
    'apoAng', 'loops', 'active', 'gate', 'accel', 'x', 'y'
]
const GUIDE_FIELDS = ['cx', 'cy', 'rx', 'ry', 'rot', 'opacity', 'fx', 'fy']

const assertSatelliteFinite = (satellite, label) => {
    for (const field of SATELLITE_FIELDS) assertFinite(satellite[field], `${label}.${field}`)
    assert.equal(typeof satellite.resting, 'boolean')
    if (satellite.guide) for (const field of GUIDE_FIELDS) assertFinite(satellite.guide[field], `${label}.guide.${field}`)
}

const satellite = (overrides = {}) => ({
    homeR: 160,
    homeA: 1.2,
    apoOffset: 0.4,
    reachMax: 900,
    coreMin: 60,
    theta: 1.2,
    vel: 0,
    apo: 160,
    peri: 160,
    apoAng: 1.2,
    resting: true,
    loops: 0,
    active: 0,
    gate: 0,
    accel: 0,
    x: 0,
    y: 0,
    guide: null,
    ...overrides
})

const weird = oneOf(0, -0, 1, -1, 1e-9, 1e9, Number.MIN_VALUE, Number.MAX_VALUE, NaN, Infinity, -Infinity)

test('C1 virtual clock initializes once, then advances by clamped real deltas', () => {
    const state = createVirtualClock()
    advanceVirtualClock(state, 1000)
    assert.deepEqual(state, { clock: 0, lastTime: 1000 })

    advanceVirtualClock(state, 6000)
    assert.deepEqual(state, { clock: 48, lastTime: 6000 }, '5s idle advances only one max step')
    advanceVirtualClock(state, 6016.67)
    approx(state.clock, 64.67)
    advanceVirtualClock(state, 6033.34)
    approx(state.clock, 81.34)
    assert.equal(state.lastTime, 6033.34)

    const long = { clock: 5e12, lastTime: 5e12 }
    advanceVirtualClock(long, 5e12 + 16.67)
    approx(long.clock - 5e12, 16.67, 1e-3)

    const backwards = { clock: 100, lastTime: 200 }
    advanceVirtualClock(backwards, 150)
    assert.deepEqual(backwards, { clock: 100, lastTime: 150 })

    const invalid = { clock: 100, lastTime: 200 }
    advanceVirtualClock(invalid, NaN)
    assert.deepEqual(invalid, { clock: 100, lastTime: 200 })
    advanceVirtualClock(invalid, Infinity)
    assert.deepEqual(invalid, { clock: 100, lastTime: 200 })
    advanceVirtualClock(invalid, 216.67)
    approx(invalid.clock, 116.67)
    assert.equal(invalid.lastTime, 216.67)

    forAll(record({ clock: float(0, 1e6), lastTime: float(0, 1e6), now: float(0, 1e6), max: float(0, 100) }), value => {
        const current = { clock: value.clock, lastTime: value.lastTime }
        advanceVirtualClock(current, value.now, value.max)
        assertFinite(current.clock, 'virtual clock')
        assertFinite(current.lastTime, 'last time')
        assert.ok(current.clock >= value.clock, 'clock never runs backwards')
        assert.ok(current.clock - value.clock <= Math.min(value.max, Math.max(0, value.now - value.lastTime)) + 1e-9)

        return true
    })
})

test('C3 satellite kernel is finite for degenerate state, time, scale, and conics', () => {
    const satelliteGen = record(Object.fromEntries(SATELLITE_FIELDS.map(field => [field, weird])))
    const stepGen = record({
        satellite: satelliteGen,
        dt: weird,
        env: weird,
        dirTo: weird,
        reachTo: weird,
        unit: weird,
        cx: weird,
        cy: weird
    })

    forAll(stepGen, ({ satellite: state, dt, env, dirTo, reachTo, unit, cx, cy }) => {
        const next = stepSatellite({ ...state, guide: null }, dt, env, dirTo, reachTo, unit, cx, cy)
        assertSatelliteFinite(next, 'satellite')

        return true
    })

    const zeroUnit = satellite()
    stepSatellite(zeroUnit, 1 / 60, 1, 0, 300, 0, 100, 100)
    assertSatelliteFinite(zeroUnit, 'unit=0')

    const malformedGuide = () => ({ cx: NaN, cy: Infinity, rx: -Infinity, ry: NaN, rot: NaN, opacity: Infinity, fx: NaN, fy: NaN })
    const frozenGuide = satellite({ guide: malformedGuide() })
    stepSatellite(frozenGuide, 0, 1, 0, 300, 0.5, 100, 100)
    assertSatelliteFinite(frozenGuide, 'dt=0 guide')

    const restingGuide = satellite({ resting: true, guide: malformedGuide() })
    stepSatellite(restingGuide, 1 / 60, 0, 0, 300, 0.5, 100, 100)
    assertSatelliteFinite(restingGuide, 'resting guide')

    const frozen = satellite()
    const before = structuredClone(frozen)
    stepSatellite(frozen, 0, 1, 0, 300, 0.5, 100, 100)
    assert.deepEqual(frozen, before, 'dt=0 leaves a valid satellite untouched')

    const degenerate = satellite({ apo: 0, peri: 0, theta: 0, apoAng: 0 })
    stepSatellite(degenerate, 1 / 60, 1, 0, 300, 0.5, 100, 100)
    assertSatelliteFinite(degenerate, 'degenerate conic')

    const core = satellite({ coreMin: 60, homeR: 160, resting: true })
    for (let frame = 0; frame < 240; frame++) {
        stepSatellite(core, 1 / 60, 1, 0.3, 300, 0.5, 100, 100)
        const distance = Math.hypot(core.x - 100, core.y - 100)
        assert.ok(distance >= 60 - 1e-6, `frame ${frame} escaped the core: ${distance}`)
    }
    assertSatelliteFinite(core, 'core guard')
})

const focusCommand = record({
    kind: oneOf('open', 'close', 'finish', 'cancel', 'leave'),
    index: int(0, 3),
    offset: int(-2, 2)
})

test('C4 focus sessions ignore stale finishes and always reopen with a new session', () => {
    let state = focusReducer(initialFocusState, { type: 'open', index: 2 })
    const firstSession = state.session
    state = focusReducer(state, { type: 'close' })
    state = focusReducer(state, { type: 'open', index: 2 })
    assert.ok(state.session > firstSession, 'same-card reopen gets a new session')
    assert.deepEqual(focusReducer(state, { type: 'finish', session: firstSession }), state, 'stale finish cannot close a newer session')

    forAll(array(focusCommand, 0, 60), commands => {
        let current = initialFocusState
        let opens = 0
        let lastOpen = null
        for (const command of commands) {
            const before = current
            const event = command.kind === 'open'
                ? { type: 'open', index: command.index }
                : command.kind === 'finish'
                    ? { type: 'finish', session: Math.max(0, current.session + command.offset) }
                    : { type: command.kind }
            current = focusReducer(current, event)

            if (command.kind === 'open') {
                opens += 1
                lastOpen = command.index
                assert.equal(current.session, opens)
                assert.equal(current.index, lastOpen)
                assert.equal(current.phase, 'opening')
            } else if (command.kind === 'finish') {
                if (event.session !== before.session) {
                    assert.deepEqual(current, before, 'stale animation event must be ignored')
                } else if (before.phase === 'opening') {
                    assert.equal(current.phase, 'open')
                } else if (before.phase === 'closing') {
                    assert.equal(current.phase, 'closed')
                    assert.equal(current.index, null)
                } else {
                    assert.deepEqual(current, before)
                }
            } else if (command.kind === 'close') {
                if (before.index === null) assert.deepEqual(current, before)
                else assert.equal(current.phase, 'closing')
            } else if (command.kind === 'leave' && before.phase !== 'opening') {
                assert.deepEqual(current, before)
            } else {
                assert.equal(current.phase, 'closed')
                assert.equal(current.index, null)
            }

            assert.equal(current.session, opens, 'session is exactly the number of opens')
            if (current.phase === 'closed') assert.equal(current.index, null)
            if (current.index !== null) assert.equal(current.index, lastOpen)
        }

        return true
    })
})

test('historical #13 constellation center always closes on CTA, Escape, and outside', () => {
    assert.equal(centerReducer(true, { type: 'cta' }), false)
    assert.equal(centerReducer(true, { type: 'escape' }), false)
    assert.equal(centerReducer(true, { type: 'outside' }), false)
    assert.equal(centerReducer(false, { type: 'toggle' }), true)

    forAll(array(oneOf('toggle', 'cta', 'escape', 'outside'), 0, 50), events => {
        let open = false
        for (const kind of events) {
            const before = open
            open = centerReducer(open, { type: kind })
            if (kind === 'toggle') assert.equal(open, !before)
            else assert.equal(open, false, `${kind} always closes the center`)
        }

        return true
    })
})

test('C14 capture cancels release inside the band and separates nearest from current well', () => {
    let state = stepCapture({ captured: false, releaseMs: 0 }, true, 120, 500, 16)
    assert.deepEqual(state, { captured: true, releaseMs: 0 })

    state = stepCapture(state, false, 500, 220, 200)
    assert.deepEqual(state, { captured: true, releaseMs: 200 })

    state = stepCapture(state, false, 500, 180, 100)
    assert.deepEqual(state, { captured: true, releaseMs: 0 }, 'returning to 180 cancels release')

    state = stepCapture(state, false, 500, 160, 100)
    assert.deepEqual(state, { captured: true, releaseMs: 0 }, 'returning to 160 holds')

    state = stepCapture(state, false, 500, 220, 100)
    assert.deepEqual(state, { captured: true, releaseMs: 100 }, 'release restarts from zero')

    state = stepCapture(state, false, 500, 220, 220)
    assert.deepEqual(state, { captured: false, releaseMs: 0 })

    let divergent = stepCapture({ captured: false, releaseMs: 0 }, false, 0, 500, 16)
    assert.deepEqual(divergent, { captured: false, releaseMs: 0 }, 'nearest=false blocks new capture')
    divergent = stepCapture(divergent, true, 0, 500, 16)
    assert.deepEqual(divergent, { captured: true, releaseMs: 0 }, 'nearest=true valid dist wins')
    divergent = stepCapture(divergent, true, 200, 100, 100)
    assert.deepEqual(divergent, { captured: true, releaseMs: 0 }, 'currentDist holds even when dist misses')
    divergent = stepCapture(divergent, false, 0, 500, 100)
    assert.deepEqual(divergent, { captured: true, releaseMs: 100 })

    forAll(array(record({
        nearest: oneOf(true, false),
        dist: oneOf(0, 129, 130, 131, 180, 210, 211, 500, NaN, Infinity),
        current: oneOf(0, 129, 130, 131, 180, 210, 211, 500, NaN, Infinity),
        dt: oneOf(0, 1, 16, 100, 320, 1000, NaN)
    }), 0, 40), steps => {
        let capture = { captured: false, releaseMs: 0 }
        for (const { nearest, dist, current, dt } of steps) {
            const before = capture
            capture = stepCapture(capture, nearest, dist, current, dt)
            assertFinite(capture.releaseMs, 'release timer')
            assert.ok(capture.releaseMs >= 0)
            assert.equal(typeof capture.captured, 'boolean')
            if (nearest && Number.isFinite(dist) && dist <= CAPTURE.capturePx) {
                assert.equal(capture.captured, true)
                assert.equal(capture.releaseMs, 0, 'recapture clears the release timer')
            }
            if (before.captured && capture.captured && capture.releaseMs > 0) {
                assert.ok(current > CAPTURE.releasePx, 'release only accumulates outside the band')
            }
            assert.ok(capture.releaseMs < CAPTURE.holdMs || !capture.captured, 'a full hold releases')
        }

        return true
    })
})

test('C15 one-card sphere is finite and colors parse to clamped bytes', () => {
    assert.deepEqual(fibonacciDirs(1), [[0, 0, 1]])
    assert.deepEqual(fibonacciDirs(0), [])

    forAll(int(1, 64), count => {
        const dirs = fibonacciDirs(count)
        assert.equal(dirs.length, count)
        let previousY = Infinity
        for (const [x, y, z] of dirs) {
            assertFinite(x, 'fibonacci x')
            assertFinite(y, 'fibonacci y')
            assertFinite(z, 'fibonacci z')
            approx(Math.hypot(x, y, z), 1, 1e-12, 'unit sphere')
            assert.ok(y < previousY, 'latitude strictly decreases')
            previousY = y
        }

        return true
    })

    assert.deepEqual(hexToRgb('#f00'), [255, 0, 0])
    assert.deepEqual(hexToRgb('#FF5B2E'), [255, 91, 46])
    assert.deepEqual(hexToRgb('rgb(300, -2, 12.7)'), [255, 0, 13])
    assert.deepEqual(hexToRgb('10 20 30'), [10, 20, 30])
    assert.deepEqual(hexToRgb('300, 400, 500'), [255, 255, 255])
    assert.deepEqual(hexToRgb('not-a-color'), [255, 91, 46])

    forAll(ascii(0, 24), value => {
        const rgb = hexToRgb(value)
        assert.equal(rgb.length, 3)
        for (const channel of rgb) {
            assert.ok(Number.isInteger(channel), `byte expected, got ${channel}`)
            assert.ok(channel >= 0 && channel <= 255)
        }

        return true
    })
})

test('orb path is continuous, C1 at the apex, extremal there, and bounded', () => {
    approx(orbPath(0), ORB_PATH.startY)
    approx(orbPath(ORB_PATH.apexAt), -ORB_PATH.apexY)
    approx(orbPath(1), 0)

    for (const g of [0, 0.1, 0.3, ORB_PATH.apexAt, 0.8, 0.99, 1]) {
        approx(orbPath(g + 1e-6), orbPath(g), 1e-4, `continuity at ${g}`)
    }

    const h = 1e-5
    const left = (orbPath(ORB_PATH.apexAt) - orbPath(ORB_PATH.apexAt - h)) / h
    const right = (orbPath(ORB_PATH.apexAt + h) - orbPath(ORB_PATH.apexAt)) / h
    approx(left, 0, 1e-3, 'left apex slope')
    approx(right, 0, 1e-3, 'right apex slope')
    approx(left, right, 1e-3, 'C1 at apex')

    let previous = orbPath(0)
    for (let step = 1; step <= 1000; step++) {
        const g = step / 1000
        const value = orbPath(g)
        if (g <= ORB_PATH.apexAt) assert.ok(value <= previous + 1e-12, 'descending to apex')
        else assert.ok(value >= previous - 1e-12, 'ascending after apex')
        assert.ok(value >= -ORB_PATH.apexY - 1e-12 && value <= ORB_PATH.startY + 1e-12)
        previous = value
    }

    for (const g of [NaN, Infinity, -Infinity]) assertFinite(orbPath(g), 'degenerate orb progress')
})

test('horizon arc spans the viewport and reaches the requested sagitta', () => {
    const vw = 1000
    const depth = 100
    const radius = horizonArcRadius(depth, vw)
    approx(radius, 1300)
    approx(radius - Math.sqrt(Math.max(0, radius * radius - vw * vw / 4)), depth)

    forAll(record({ vw: float(1, 5000), depth: float(0.5, 2000) }), value => {
        const r = horizonArcRadius(value.depth, value.vw)
        assertFinite(r, 'horizon radius')
        assert.ok(r > 0)
        const sagitta = r - Math.sqrt(Math.max(0, r * r - value.vw * value.vw / 4))
        approx(sagitta, Math.min(value.depth, value.vw * value.vw / (4 * value.depth)), 1e-9, 'sagitta')

        return true
    })

    assert.equal(horizonArcRadius(0, 1000), 0)
    for (const [sag, width] of [[100, NaN], [NaN, 1000], [-5, 1000], [100, 0]]) {
        assertFinite(horizonArcRadius(sag, width), 'degenerate horizon')
    }
})

test('orbit projection applies Y then X rotation and perspective to screen space', () => {
    const project = (dir, radius, rotX, rotY, perspective = 300, vw = 1000, vh = 800) =>
        projectOrbitCard(dir, radius, rotX, rotY, perspective, vw, vh)

    const front = project([0, 0, 1], 100, 0, 0)
    approx(front.z, 100)
    approx(front.scale, 1.5)
    approx(front.sx, 500)
    approx(front.sy, 400)
    approx(front.depth, 1)
    assert.equal(front.inFront, true)

    const yaw = project([0, 0, 1], 100, 0, 90)
    approx(yaw.z, 0)
    approx(yaw.scale, 1)
    approx(yaw.sx, 600)
    approx(yaw.sy, 400)

    const side = project([1, 0, 0], 100, 0, 90)
    approx(side.z, -100)
    approx(side.scale, 0.75)
    approx(side.sx, 500)
    approx(side.sy, 400)
    approx(side.depth, 0)
    assert.equal(side.inFront, false)

    const top = project([0, 0, 1], 100, 90, 0)
    approx(top.z, 0)
    approx(top.scale, 1)
    approx(top.sy, 300)
    approx(top.depth, 0.5)

    const ordered = project([1, 0, 0], 100, 90, 90)
    approx(ordered.z, 0)
    approx(ordered.sy, 500)

    const offCenter = project([1, 0, 0], 100, 0, 0, 400, 800, 600)
    approx(offCenter.scale, 1)
    approx(offCenter.sx, 500)
    approx(offCenter.sy, 300)

    const small = project([0, 0, 1], 0.5, 0, 0)
    approx(small.z, 0.5)
    approx(small.depth, 0.75)
    approx(small.scale, 300 / 299.5)

    const scaled = project([1, 1, 1], 100, 0, 0, 400)
    approx(scaled.z, 100)
    approx(scaled.scale, 4 / 3)
    approx(scaled.sx, 500 + 400 / 3)
    approx(scaled.sy, 400 + 400 / 3)

    forAll(record({
        dx: weird, dy: weird, dz: weird, radius: weird,
        rotX: weird, rotY: weird, perspective: weird, vw: weird, vh: weird
    }), value => {
        const projection = projectOrbitCard(
            [value.dx, value.dy, value.dz], value.radius, value.rotX, value.rotY,
            value.perspective, value.vw, value.vh
        )
        for (const field of ['sx', 'sy', 'scale', 'z', 'depth']) assertFinite(projection[field], `projection.${field}`)
        assert.ok(projection.scale >= 0)
        assert.ok(projection.depth >= 0 && projection.depth <= 1)
        assert.equal(projection.inFront, projection.z > 0)

        return true
    })
})

test('hitTestCards returns the topmost front card in one bounded pass', () => {
    const cards = [
        { cx: 10, cy: 10, w: 20, h: 20, z: 1, inFront: true },
        { cx: 10, cy: 10, w: 20, h: 20, z: 5, inFront: true },
        { cx: 100, cy: 100, w: 10, h: 10, z: 9, inFront: true }
    ]
    assert.equal(hitTestCards(cards, 10, 10), 1)
    assert.equal(hitTestCards(cards, 100, 100), 2)
    assert.equal(hitTestCards(cards, 50, 50), null)
    assert.equal(hitTestCards(cards, 20, 20), 1, 'edges are inclusive')
    assert.equal(hitTestCards(cards, 21, 10), null)

    const tie = [
        { cx: 10, cy: 10, w: 20, h: 20, z: 5, inFront: true },
        { cx: 10, cy: 10, w: 20, h: 20, z: 5, inFront: true }
    ]
    assert.equal(hitTestCards(tie, 10, 10), 1, 'equal z favors the later DOM card')
    assert.equal(hitTestCards([
        { cx: 10, cy: 10, w: 20, h: 20, z: 9, inFront: false },
        { cx: 10, cy: 10, w: 20, h: 20, z: 1, inFront: true }
    ], 10, 10), 1, 'back cards are skipped')
    assert.equal(hitTestCards([
        { cx: NaN, cy: 10, w: 20, h: 20, z: 9, inFront: true },
        { cx: 10, cy: Infinity, w: 20, h: 20, z: 9, inFront: true },
        { cx: 10, cy: 10, w: NaN, h: 20, z: 9, inFront: true },
        { cx: 10, cy: 10, w: 20, h: NaN, z: 9, inFront: true },
        { cx: 10, cy: 10, w: 20, h: 20, z: NaN, inFront: true },
        { cx: 10, cy: 10, w: 20, h: 20, z: 1, inFront: true }
    ], 10, 10), 5, 'non-finite cards are skipped')

    const reads = new Map()
    const proxied = cards.map((card, index) => new Proxy(card, {
        get(target, key) {
            const id = `${index}:${String(key)}`
            reads.set(id, (reads.get(id) ?? 0) + 1)

            return target[key]
        }
    }))
    hitTestCards(proxied, 10, 10)
    for (const [id, count] of reads) assert.equal(count, 1, `${id} read ${count} times`)

    forAll(record({
        cards: array(record({
            cx: float(-100, 100), cy: float(-100, 100), w: float(0, 50), h: float(0, 50),
            z: float(-10, 10), inFront: oneOf(true, false)
        }), 0, 6),
        x: float(-150, 150),
        y: float(-150, 150)
    }), ({ cards: hitCards, x, y }) => {
        const containing = hitCards
            .map((card, index) => ({ card, index }))
            .filter(({ card }) => card.inFront && card.w > 0 && card.h > 0 && Math.abs(x - card.cx) <= card.w / 2 && Math.abs(y - card.cy) <= card.h / 2)
        const expected = containing.length
            ? containing.reduce((best, item) => item.card.z >= best.card.z ? item : best).index
            : null
        assert.equal(hitTestCards(hitCards, x, y), expected)

        return true
    })
})

test('flood radius and color are continuous across every phase knot', () => {
    const maxRadius = 1000
    const knots = [FLOOD_MASK.start, FLOOD_MASK.done, FLOOD_MASK.flashStart, FLOOD_MASK.flashPeak, FLOOD_MASK.explodeStart, 1]
    for (const raw of knots) {
        const eps = 1e-7
        const before = floodRadius(floodProgress(raw), floodCollapse(raw), maxRadius)
        const after = floodRadius(floodProgress(raw + eps), floodCollapse(raw + eps), maxRadius)
        assertFinite(before, 'flood radius before knot')
        assertFinite(after, 'flood radius after knot')
        approx(before, after, 0.1, `flood continuity at ${raw}`)
    }

    approx(floodRadius(1, 0, maxRadius), FLOOD_MASK.minRadius)
    approx(floodRadius(1, 1e-9, maxRadius), FLOOD_MASK.minRadius, 1e-6)
    approx(floodRadius(1, FLOOD_MASK.flashPeak, maxRadius), FLOOD_MASK.minRadius * (1 + FLOOD_MASK.flashGrow))
    approx(floodRadius(1, FLOOD_MASK.explodeStart, maxRadius), 0)
    approx(floodRadius(1, 1, maxRadius), maxRadius * FLOOD_MASK.overshoot)

    assert.deepEqual(floodRgb(0, [255, 91, 46]), [255, 91, 46])
    assert.deepEqual(floodRgb(FLOOD_MASK.flashStart, [255, 91, 46]), [255, 91, 46])
    assert.deepEqual(floodRgb(FLOOD_MASK.flashPeak, [255, 91, 46]), [255, 255, 255])
    assert.deepEqual(floodRgb(FLOOD_MASK.explodeStart, [255, 91, 46]), [238, 235, 228])

    for (let step = 0; step <= 100; step++) {
        const collapse = step / 100
        const before = floodRgb(collapse, [255, 91, 46])
        const after = floodRgb(collapse + 1e-6, [255, 91, 46])
        for (let channel = 0; channel < 3; channel++) approx(before[channel], after[channel], 1, 'flood color continuity')
    }

    forAll(record({ progress: float(-1, 2), collapse: float(-1, 2), maxRadius: float(0, 5000) }), value => {
        const radius = floodRadius(value.progress, value.collapse, value.maxRadius)
        assertFinite(radius, 'flood radius')
        assert.ok(radius >= 0)

        return true
    })
})

test('jelly curve hits hand-derived knots, stays continuous, and respects its bounds', () => {
    for (const [t, expected] of [[0, 0], [0.3, -140], [0.85, 0], [1.02, 22], [1.18, -12], [1.3, 0]]) {
        approx(curveAt(t), expected)
    }
    for (const t of [0.3, 0.85, 1.02, 1.18, 1.3]) {
        approx(curveAt(t - 1e-7), curveAt(t), 1e-4, `left knot ${t}`)
        approx(curveAt(t + 1e-7), curveAt(t), 1e-4, `right knot ${t}`)
    }

    forAll(float(-1, 2), t => {
        const value = curveAt(t)
        assertFinite(value, 'jelly')
        assert.ok(value >= -140 - 1e-9 && value <= 22 + 1e-9)

        return true
    })

    assert.equal(curveAt(-1), 0)
    assert.equal(curveAt(2), 0)
    assert.equal(curveAt(NaN), 0)
})

test('satellite envelope holds then releases inside its bounds', () => {
    assert.equal(satelliteEnvelope(0), 1)
    assert.equal(satelliteEnvelope(0.9), 1)
    approx(satelliteEnvelope(1.35), 0.84375)
    assert.equal(satelliteEnvelope(2.7), 0)
    assert.equal(satelliteEnvelope(NaN), 0)

    forAll(float(-5, 10), elapsed => {
        const value = satelliteEnvelope(elapsed)
        assertFinite(value, 'envelope')
        assert.ok(value >= 0 && value <= 1)

        return true
    })
})

test('story window diff clamps positional windows and returns exact sets', () => {
    assert.deepEqual(computeWindowDiff(5, 9, 8, 12, 20), {
        add: [10, 11, 12],
        remove: [5, 6, 7]
    })
    assert.deepEqual(computeWindowDiff(0, -1, 0, 3, 10), { add: [0, 1, 2, 3], remove: [] })
    assert.deepEqual(computeWindowDiff(2, 5, 0, -1, 10), { add: [], remove: [2, 3, 4, 5] })
    assert.deepEqual(computeWindowDiff(-5, 20, 8, 40, 10), { add: [], remove: [0, 1, 2, 3, 4, 5, 6, 7] })
    assert.deepEqual(computeWindowDiff(8, 40, -5, 3, 10), { add: [0, 1, 2, 3], remove: [8, 9] })
    assert.deepEqual(computeWindowDiff(0, 3, 12, 20, 10), { add: [], remove: [0, 1, 2, 3] })
    assert.deepEqual(computeWindowDiff(0, 3, 0, 3, 0), { add: [], remove: [] })

    const windowSet = (lo, hi, length) => {
        const values = new Set()
        const high = Math.min(length - 1, hi)
        if (lo <= high) for (let i = Math.max(0, lo); i <= high; i++) values.add(i)

        return values
    }

    forAll(record({
        prevLo: int(-20, 20), prevHi: int(-20, 20),
        nextLo: int(-20, 20), nextHi: int(-20, 20),
        length: int(0, 20)
    }), ({ prevLo, prevHi, nextLo, nextHi, length }) => {
        const { add, remove } = computeWindowDiff(prevLo, prevHi, nextLo, nextHi, length)
        const previousSet = windowSet(prevLo, prevHi, length)
        const nextSet = windowSet(nextLo, nextHi, length)

        assert.deepEqual(add, [...nextSet].filter(value => !previousSet.has(value)))
        assert.deepEqual(remove, [...previousSet].filter(value => !nextSet.has(value)))
        for (const value of add) assert.ok(!remove.includes(value))

        return true
    })
})

test('keplerShear is bounded, finite, and faster on inner orbits than outer orbits', () => {
    assert.ok(keplerShear(130) > keplerShear(240))
    assert.ok(keplerShear(240) > keplerShear(540))
    approx(keplerShear(240, 240), 1)

    forAll(record({ r: weird, ref: weird }), ({ r, ref }) => {
        const shear = keplerShear(r, ref)
        assertFinite(shear, 'keplerShear')
        assert.ok(shear >= 0.58 && shear <= 1.55)

        return true
    })
})

test('stageTargetAngle keeps visible planets in place and slews occluded ones onto stage', () => {
    // Already visible on left stage: no slew needed.
    assert.equal(stageTargetAngle(Math.PI, 200, 600, 450, 1440, 900, 860, 64), null)

    // Off-screen below bottom edge (y = 450 + 520 = 970 > 900 - 64): returns a visible target angle.
    const slewed = stageTargetAngle(Math.PI / 2, 520, 600, 450, 1440, 900, 860, 64)
    assert.notEqual(slewed, null)
    assertFinite(slewed, 'slewed angle')
    const sx = 600 + Math.cos(slewed) * 520
    const sy = 450 + Math.sin(slewed) * 520
    assert.ok(sx >= 64 && sx <= 860 && sy >= 64 && sy <= 900 - 64, `slewed onto stage: (${sx}, ${sy})`)

    // Behind right-side PR veil (x = 600 + 340 = 940 > 860): slews left of veil.
    const fromVeil = stageTargetAngle(0, 340, 600, 450, 1440, 900, 860, 64)
    assert.notEqual(fromVeil, null)
    assert.ok(600 + Math.cos(fromVeil) * 340 <= 860)

    // Inside top-left headline exclusion box: slews into the lower-left stage pocket near preferredY.
    const exclude = { left: 0, top: 0, right: 480, bottom: 420 }
    const fromHeadline = stageTargetAngle(-Math.PI * 0.78, 420, 648, 468, 1440, 900, 820, 64, exclude, 680)
    assert.notEqual(fromHeadline, null)
    const hx = 648 + Math.cos(fromHeadline) * 420
    const hy = 468 + Math.sin(fromHeadline) * 420
    assert.ok(hx > exclude.right || hy > exclude.bottom, `slewed clear of headline box: (${hx}, ${hy})`)
    assert.ok(hy > 500, `preferred lower stage pocket near row y=680: (${hx}, ${hy})`)

    forAll(record({
        angle: weird, radiusPx: weird, cx: weird, cy: weird,
        width: weird, height: weird, veilX: weird, margin: weird
    }), v => {
        const out = stageTargetAngle(v.angle, v.radiusPx, v.cx, v.cy, v.width, v.height, v.veilX, v.margin)
        if (out !== null) {
            assertFinite(out, 'stageTargetAngle')
            assert.ok(out >= -Math.PI && out <= Math.PI)
        }

        return true
    })
})

test('stepOrreryBody applies time dilation, cursor pull, shockwave, and recovers from non-finite inputs', () => {
    const makeBody = (radius = 195, duration = 20) => ({
        radius,
        duration,
        angle: 0,
        omega: 0,
        pullX: 0,
        pullY: 0,
        waveOffset: 0,
        moonDuration: 12,
        moonAngle: 0,
        x: 0,
        y: 0
    })

    const free = stepOrreryBody(makeBody(), {
        dt: 0.05, scale: 1, cx: 500, cy: 400, spinVel: 0,
        lockMode: 'none', slewTarget: null, pointerX: null, pointerY: null,
        waveRadius: 0, waveStrength: 0
    })
    const locked = stepOrreryBody(makeBody(), {
        dt: 0.05, scale: 1, cx: 500, cy: 400, spinVel: 0,
        lockMode: 'direct', slewTarget: null, pointerX: null, pointerY: null,
        waveRadius: 0, waveStrength: 0
    })
    assert.ok(locked.angle < free.angle * 0.2, 'direct lock dilates orbital speed')

    // Cursor near planet attracts it toward pointer.
    const pulled = stepOrreryBody(makeBody(200, 20), {
        dt: 0.05, scale: 1, cx: 500, cy: 400, spinVel: 0,
        lockMode: 'none', slewTarget: null, pointerX: 740, pointerY: 430,
        waveRadius: 0, waveStrength: 0
    })
    assert.ok(pulled.pullX > 0 && pulled.pullY > 0, 'cursor gravity pulls planet toward pointer')

    // Shockwave passing planet's orbital radius pushes it radially outward.
    const waved = stepOrreryBody(makeBody(200, 20), {
        dt: 0.05, scale: 1, cx: 500, cy: 400, spinVel: 0,
        lockMode: 'none', slewTarget: null, pointerX: null, pointerY: null,
        waveRadius: 200, waveStrength: 12
    })
    assert.ok(waved.waveOffset > 0, 'shockwave displaces planet outward')

    forAll(record({
        radius: weird, duration: weird, angle: weird, omega: weird,
        pullX: weird, pullY: weird, waveOffset: weird, moonDuration: weird, moonAngle: weird,
        dt: weird, scale: weird, cx: weird, cy: weird, spinVel: weird,
        lockMode: oneOf('none', 'direct', 'row'),
        slewTarget: oneOf(null, 0, -1.5, NaN),
        pointerX: oneOf(null, 300, NaN, Infinity),
        pointerY: oneOf(null, 300, NaN, -Infinity),
        waveRadius: weird, waveStrength: weird
    }), v => {
        const body = stepOrreryBody({
            radius: v.radius, duration: v.duration, angle: v.angle, omega: v.omega,
            pullX: v.pullX, pullY: v.pullY, waveOffset: v.waveOffset,
            moonDuration: v.moonDuration, moonAngle: v.moonAngle, x: NaN, y: NaN
        }, {
            dt: v.dt, scale: v.scale, cx: v.cx, cy: v.cy, spinVel: v.spinVel,
            lockMode: v.lockMode, slewTarget: v.slewTarget,
            pointerX: v.pointerX, pointerY: v.pointerY,
            waveRadius: v.waveRadius, waveStrength: v.waveStrength
        })
        for (const key of ['radius', 'duration', 'angle', 'omega', 'pullX', 'pullY', 'waveOffset', 'moonAngle', 'x', 'y']) {
            assertFinite(body[key], `orrery.${key}`)
        }

        return true
    })
})

test('ballisticCapturePoint hits exact endpoints and bends smoothly between them', () => {
    assert.deepEqual(ballisticCapturePoint(100, 200, 500, 400, 600, 450, 0), { x: 100, y: 200 })
    assert.deepEqual(ballisticCapturePoint(100, 200, 500, 400, 600, 450, 1), { x: 500, y: 400 })
    const mid = ballisticCapturePoint(100, 200, 500, 400, 600, 450, 0.4)
    // Midpoint should deviate from collinear midpoint line y = 0.5x + 150.
    assert.ok(Math.abs(mid.y - (0.5 * mid.x + 150)) > 10, 'trajectory arcs instead of flying straight')

    forAll(record({
        x0: weird, y0: weird, x1: weird, y1: weird, cx: weird, cy: weird, p: weird
    }), v => {
        const pt = ballisticCapturePoint(v.x0, v.y0, v.x1, v.y1, v.cx, v.cy, v.p)
        assertFinite(pt.x, 'capture.x')
        assertFinite(pt.y, 'capture.y')

        return true
    })
})
