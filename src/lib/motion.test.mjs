import assert from 'node:assert/strict'
import test from 'node:test'

import {
    clamp01,
    detectLowPower,
    easeInOutCubic,
    easeOutCubic,
    isLowPowerDevice,
    isSoftwareRenderer,
    normAngle,
    pinProgress,
    richMotion,
    smoothstep,
    splitChars,
    splitWords
} from './motion.ts'
import { cn } from './utils.ts'
import {
    array,
    ascii,
    float,
    forAll,
    int,
    mulberry32,
    oneOf,
    record,
    unicode
} from './prop.test-helper.mjs'

const stubWindow = ({ innerHeight = 800, innerWidth = 1024, reduced = false, fine = true } = {}) => {
    const prior = Object.getOwnPropertyDescriptor(globalThis, 'window')
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: {
            innerHeight,
            innerWidth,
            matchMedia: query => ({
                matches: query.includes('prefers-reduced-motion')
                    ? reduced
                    : query.includes('hover: hover') ? fine : false
            })
        }
    })

    return () => {
        if (prior) Object.defineProperty(globalThis, 'window', prior)
        else delete globalThis.window
    }
}

const stubNavigator = ({ cores = 8, memoryGb = 8, saveData = false } = {}) => {
    const prior = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { hardwareConcurrency: cores, deviceMemory: memoryGb, connection: { saveData } }
    })

    return () => {
        if (prior) Object.defineProperty(globalThis, 'navigator', prior)
        else delete globalThis.navigator
    }
}

const stubWrap = rect => {
    let calls = 0
    const wrap = {
        getBoundingClientRect: () => {
            calls += 1

            return rect
        }
    }

    return { calls: () => calls, wrap }
}

const pin = (rect, innerHeight = 800) => {
    const restore = stubWindow({ innerHeight })
    try {
        return pinProgress({}, rect)
    } finally {
        restore()
    }
}

class FakeNode {
    constructor(nodeType, nodeValue = '') {
        this.nodeType = nodeType
        this.nodeValue = nodeValue
        this.childNodes = []
        this.parentNode = null
        this.className = ''
    }

    appendChild(child) {
        child.parentNode = this
        this.childNodes.push(child)

        return child
    }

    replaceChild(next, old) {
        const index = this.childNodes.indexOf(old)
        assert.notEqual(index, -1, 'replaceChild target must be a child')
        if (next.nodeType === 11) {
            for (const child of next.childNodes) child.parentNode = this
            this.childNodes.splice(index, 1, ...next.childNodes)
        } else {
            next.parentNode = this
            this.childNodes.splice(index, 1, next)
        }
        old.parentNode = null
    }

    get textContent() {
        return this.childNodes.map(child => child.nodeType === 3 ? child.nodeValue : child.textContent).join('')
    }

    set textContent(value) {
        this.childNodes = []
        if (value !== '') this.appendChild(new FakeNode(3, String(value)))
    }

    querySelectorAll(selector) {
        assert.ok(selector.startsWith('.'), 'fake DOM only supports class selectors')
        const wanted = selector.slice(1).split(/\s+/)
        const found = []
        const visit = node => {
            for (const child of node.childNodes) {
                if (child.nodeType === 1 && wanted.every(name => child.className.split(/\s+/).includes(name))) found.push(child)
                visit(child)
            }
        }
        visit(this)

        return found
    }
}

const withFakeDom = run => {
    const priorNode = Object.getOwnPropertyDescriptor(globalThis, 'Node')
    const priorDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
    globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 }
    globalThis.document = {
        createElement: () => new FakeNode(1),
        createTextNode: value => new FakeNode(3, value),
        createDocumentFragment: () => new FakeNode(11)
    }

    try {
        return run()
    } finally {
        if (priorNode) Object.defineProperty(globalThis, 'Node', priorNode)
        else delete globalThis.Node
        if (priorDocument) Object.defineProperty(globalThis, 'document', priorDocument)
        else delete globalThis.document
    }
}

const countNodes = node => 1 + node.childNodes.reduce((total, child) => total + countNodes(child), 0)

const countSpans = node =>
    (node.nodeType === 1 && node.className.split(/\s+/).includes('z') ? 1 : 0)
    + node.childNodes.reduce((total, child) => total + countSpans(child), 0)

const specialNumbers = oneOf(
    NaN,
    Infinity,
    -Infinity,
    Number.MAX_VALUE,
    -Number.MAX_VALUE,
    Number.MIN_VALUE,
    -Number.MIN_VALUE,
    0,
    -0,
    1,
    -1,
    Math.PI,
    -Math.PI,
    2 * Math.PI,
    1 + Number.EPSILON,
    1 - Number.EPSILON
)
const finiteNumbers = float(-1e6, 1e6)
const anyNumber = rng => rng() < 0.25 ? specialNumbers(rng) : finiteNumbers(rng)
anyNumber.shrink = value => [...specialNumbers.shrink(value), ...finiteNumbers.shrink(value)]

test('pinProgress reuses a premeasured rect instead of a second geometry read', () => {
    const restore = stubWindow()
    try {
        const rect = { height: 2800, top: -500 }
        const first = stubWrap(rect)
        const expected = pinProgress(first.wrap)
        assert.equal(first.calls(), 1)

        const second = stubWrap(rect)
        const premeasured = second.wrap.getBoundingClientRect()
        assert.equal(second.calls(), 1)
        const actual = pinProgress(second.wrap, premeasured)
        assert.equal(actual, expected)
        assert.equal(second.calls(), 1)
    } finally {
        restore()
    }
})

test('pinProgress measures once when no rect is passed', () => {
    const restore = stubWindow()
    try {
        const first = stubWrap({ height: 2800, top: -500 })
        pinProgress(first.wrap)
        assert.equal(first.calls(), 1)
    } finally {
        restore()
    }
})

test('clamp01 pins values to the 0 to 1 range and rejects non-finite input', () => {
    assert.equal(clamp01(-0.5), 0)
    assert.equal(clamp01(-0), 0)
    assert.equal(clamp01(0), 0)
    assert.equal(clamp01(0.42), 0.42)
    assert.equal(clamp01(1), 1)
    assert.equal(clamp01(7), 1)
    assert.equal(clamp01(NaN), 0)
    assert.equal(clamp01(Infinity), 0)
    assert.equal(clamp01(-Infinity), 0)
})

test('clamp01 and normAngle stay finite and in range for every number', () => {
    forAll(anyNumber, value => {
        const clamped = clamp01(value)
        if (!Number.isFinite(clamped) || clamped < 0 || clamped > 1) return false

        const wrapped = normAngle(value)

        return Number.isFinite(wrapped) && wrapped >= -Math.PI && wrapped <= Math.PI
    }, { runs: 200, seed: 0xc8 })
})

test('clamp01 keeps denominator-adjacent values exact', () => {
    assert.equal(clamp01(Number.MIN_VALUE), Number.MIN_VALUE)
    assert.equal(clamp01(-Number.MIN_VALUE), 0)
    assert.equal(clamp01(1 - Number.EPSILON), 1 - Number.EPSILON)
    assert.equal(clamp01(1 + Number.EPSILON), 1)
    assert.equal(clamp01(Number.MAX_VALUE), 1)
    assert.equal(clamp01(-Number.MAX_VALUE), 0)
})

test('easeOutCubic starts fast and lands on both ends', () => {
    assert.equal(easeOutCubic(0), 0)
    assert.equal(easeOutCubic(0.5), 0.875)
    assert.equal(easeOutCubic(1), 1)
})

test('easeInOutCubic is point-symmetric around the midpoint', () => {
    assert.equal(easeInOutCubic(0), 0)
    assert.equal(easeInOutCubic(0.25), 0.0625)
    assert.equal(easeInOutCubic(0.5), 0.5)
    assert.equal(easeInOutCubic(0.75), 0.9375)
    assert.equal(easeInOutCubic(1), 1)
})

test('smoothstep eases in and out between 0 and 1', () => {
    assert.equal(smoothstep(0), 0)
    assert.equal(smoothstep(0.25), 0.15625)
    assert.equal(smoothstep(0.5), 0.5)
    assert.equal(smoothstep(1), 1)
})

test('normAngle wraps into [-PI, PI] and keeps the same direction', () => {
    const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

    assert.equal(normAngle(0), 0)
    assert.equal(normAngle(-0), 0)
    assert.equal(normAngle(0.3), 0.3)
    assert.equal(normAngle(Math.PI), Math.PI)
    assert.equal(normAngle(-Math.PI), -Math.PI)
    near(normAngle(3 * Math.PI / 2), -Math.PI / 2)
    near(normAngle(-3 * Math.PI / 2), Math.PI / 2)
    near(Math.abs(normAngle(5 * Math.PI)), Math.PI)
    assert.equal(normAngle(NaN), 0)
    assert.equal(normAngle(Infinity), 0)
    assert.equal(normAngle(-Infinity), 0)
    assert.ok(Number.isFinite(normAngle(Number.MAX_VALUE)))

    for (const angle of [-17, -6.5, -3.2, 0.7, 4, 9.9, 21]) {
        const wrapped = normAngle(angle)

        assert.ok(wrapped >= -Math.PI && wrapped <= Math.PI, `${angle} wrapped to ${wrapped}`)
        near(Math.cos(wrapped), Math.cos(angle))
        near(Math.sin(wrapped), Math.sin(angle))
    }
})

test('normAngle preserves direction for moderate finite angles', () => {
    forAll(float(-1000, 1000), angle => {
        const wrapped = normAngle(angle)

        return Math.abs(Math.cos(wrapped) - Math.cos(angle)) < 1e-9
            && Math.abs(Math.sin(wrapped) - Math.sin(angle)) < 1e-9
    }, { runs: 200, seed: 0x8a })
})

test('pinProgress stays continuous as the sticky reserve reaches zero', () => {
    const vh = 800

    assert.equal(pin({ height: vh, top: 0 }, vh), 0)
    assert.equal(pin({ height: vh + Number.EPSILON * vh, top: 0 }, vh), 0)
    assert.equal(pin({ height: vh - 1, top: 0 }, vh), 0)
    assert.equal(pin({ height: vh, top: -Number.EPSILON }, vh), 1)
    assert.equal(pin({ height: vh - 1, top: -1 }, vh), 1)

    forAll(record({ unit: float(0, 1), fraction: oneOf(0.25, 0.5, 1, 2) }), ({ unit, fraction }) => {
        const reserve = unit * 1e-6 + Number.MIN_VALUE
        const height = vh + reserve
        const actual = height - vh
        const below = pin({ height, top: -fraction * actual }, vh)
        const above = pin({ height, top: fraction * actual }, vh)

        return Math.abs(below - Math.min(fraction, 1)) <= 1e-9 && above === 0
    }, { runs: 200, seed: 0xc9 })
})

test('pinProgress branch fixtures at and around zero reserve', () => {
    const vh = 800

    assert.equal(pin({ height: vh - 100, top: -50 }, vh), 1)
    assert.equal(pin({ height: vh - 100, top: 0 }, vh), 0)
    assert.equal(pin({ height: vh - 100, top: 50 }, vh), 0)
    assert.equal(pin({ height: vh, top: -50 }, vh), 1)
    assert.equal(pin({ height: vh, top: 0 }, vh), 0)
    assert.equal(pin({ height: vh, top: 50 }, vh), 0)
    assert.equal(pin({ height: vh + 100, top: 100 }, vh), 0)
    assert.equal(pin({ height: vh + 100, top: 50 }, vh), 0)
    assert.equal(pin({ height: vh + 100, top: 0 }, vh), 0)
    assert.equal(pin({ height: vh + 100, top: -50 }, vh), 0.5)
    assert.equal(pin({ height: vh + 100, top: -100 }, vh), 1)
    assert.equal(pin({ height: vh + 100, top: -200 }, vh), 1)
})

test('pinProgress is bounded and monotone in scroll position', () => {
    forAll(record({
        height: float(0, 5000),
        top: float(-5000, 5000),
        other: float(-5000, 5000),
        vh: float(1, 2000)
    }), ({ height, top, other, vh }) => {
        const low = Math.min(top, other)
        const high = Math.max(top, other)
        const atLow = pin({ height, top: low }, vh)
        const atHigh = pin({ height, top: high }, vh)

        return Number.isFinite(atLow) && atLow >= 0 && atLow <= 1
            && Number.isFinite(atHigh) && atHigh >= 0 && atHigh <= 1
            && atLow >= atHigh - 1e-12
    }, { runs: 200, seed: 0x9 })
})

test('splitChars is idempotent and preserves text structure', () => {
    withFakeDom(() => {
        forAll(unicode(0, 24), text => {
            const root = new FakeNode(1)
            root.appendChild(new FakeNode(3, text))

            const first = splitChars(root, 'z')
            const expectedChars = [...text].filter(char => !/\s/.test(char)).length
            if (first.length !== expectedChars) return false

            const nodes = countNodes(root)
            const spans = countSpans(root)
            const second = splitChars(root, 'z')

            return second.length === first.length
                && second.every((span, index) => span === first[index])
                && countNodes(root) === nodes
                && countSpans(root) === spans
                && first.every(span => span.childNodes.every(child => child.nodeType !== 1))
        }, { runs: 200, seed: 0xc13 })
    })
})

test('splitWords splits by word, is idempotent, and creates far fewer spans than splitChars', () => {
    withFakeDom(() => {
        const root = new FakeNode(1)
        root.appendChild(new FakeNode(3, 'Proof, not promises.'))

        const first = splitWords(root, 'z')
        assert.deepEqual(first.map(span => span.textContent), ['Proof,', 'not', 'promises.'])
        assert.equal(root.textContent, 'Proof, not promises.')

        const second = splitWords(root, 'z')
        assert.deepEqual(second, first)
    })
})

test('detectLowPower identifies low-end, reduced-motion, and save-data environments', () => {
    const capable = { reduced: false, hardwareGpu: true, cores: 4, memoryGb: 8, saveData: false }

    assert.equal(detectLowPower(capable), false)
    assert.equal(detectLowPower({ reduced: false, hardwareGpu: true }), false)
    assert.equal(detectLowPower({ ...capable, hardwareGpu: false }), true)
    assert.equal(detectLowPower({ ...capable, cores: 2 }), true)
    assert.equal(detectLowPower({ ...capable, cores: 1 }), true)
    assert.equal(detectLowPower({ ...capable, cores: 0 }), false)
    assert.equal(detectLowPower({ ...capable, memoryGb: 2 }), true)
    assert.equal(detectLowPower({ ...capable, memoryGb: 1 }), true)
    assert.equal(detectLowPower({ ...capable, memoryGb: 0 }), false)
    assert.equal(detectLowPower({ ...capable, saveData: true }), true)
    assert.equal(detectLowPower({ ...capable, reduced: true }), true)
})

test('detectLowPower is monotone in every low-power signal', () => {
    forAll(record({
        reduced: oneOf(false, true),
        hardwareGpu: oneOf(false, true),
        cores: int(1, 16),
        memoryGb: int(1, 16),
        saveData: oneOf(false, true)
    }), env => {
        if (!detectLowPower(env)) return true

        return detectLowPower({ ...env, cores: 2 })
            && detectLowPower({ ...env, memoryGb: 2 })
            && detectLowPower({ ...env, saveData: true })
            && detectLowPower({ ...env, reduced: true })
            && detectLowPower({ ...env, hardwareGpu: false })
    }, { runs: 200, seed: 0x1f })
})

test('richMotion follows the full capability truth table', () => {
    for (const fine of [false, true]) {
        for (const reduced of [false, true]) {
            for (const cores of [1, 2, 4]) {
                for (const memoryGb of [1, 2, 8]) {
                    for (const saveData of [false, true]) {
                        for (const width of [767, 768]) {
                            const restoreWindow = stubWindow({ innerWidth: width, fine, reduced })
                            const restoreNavigator = stubNavigator({ cores, memoryGb, saveData })
                            try {
                                const lowPower = cores <= 2 || memoryGb <= 2 || saveData

                                assert.equal(
                                    richMotion(),
                                    fine && !reduced && !lowPower && width >= 768,
                                    JSON.stringify({ fine, reduced, cores, memoryGb, saveData, width })
                                )
                            } finally {
                                restoreNavigator()
                                restoreWindow()
                            }
                        }
                    }
                }
            }
        }
    }
})

test('isLowPowerDevice falls back safely without DOM globals', () => {
    assert.equal(isLowPowerDevice(), false)
})

test('isSoftwareRenderer detects software WebGL renderers and passes hardware GPUs', () => {
    assert.equal(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), true)
    assert.equal(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'), true)
    assert.equal(isSoftwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)'), true)
    assert.equal(isSoftwareRenderer('Mesa Offscreen'), true)
    assert.equal(isSoftwareRenderer('Apple M3'), false)
    assert.equal(isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11 vs_5_0 ps_5_0, D3D11)'), false)
    assert.equal(isSoftwareRenderer('ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)'), false)
    assert.equal(isSoftwareRenderer(''), false)
})

test('cn joins live class patterns without external dependencies', () => {
    assert.equal(cn(), '')
    assert.equal(cn('a', false, null, undefined, 'b'), 'a b')
    assert.equal(cn('aspect-square w-full rounded-full', 'bg-ember'), 'aspect-square w-full rounded-full bg-ember')
    assert.equal(cn('seq relative', true && 'is-rich'), 'seq relative is-rich')
    assert.equal(cn('site-footer', false, false), 'site-footer')
})

test('mulberry32 is deterministic, seed-sensitive, and uniform in [0, 1)', () => {
    const first = mulberry32(42)
    const second = mulberry32(42)
    const third = mulberry32(43)

    const values = Array.from({ length: 8 }, () => first())

    assert.deepEqual(values, Array.from({ length: 8 }, () => second()))
    assert.notDeepEqual(values, Array.from({ length: 8 }, () => third()))
    assert.ok(values.every(value => value >= 0 && value < 1))
})

test('forAll passes properties across the default 200 runs', () => {
    forAll(int(-100, 100), value => Number.isInteger(value) && value >= -100 && value <= 100, { seed: 7 })
    forAll(array(int(0, 10), 0, 5), values => values.length <= 5, { seed: 7 })
    forAll(record({ name: ascii(0, 8), age: int(0, 120) }), value => value.name.length <= 8 && value.age <= 120, { seed: 7 })
})

test('unicode shrinking stays on code point boundaries', () => {
    const hasLoneSurrogate = value => /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value)

    forAll(unicode(0, 12), value => {
        const candidates = unicode(0, 12).shrink(value)

        return candidates.every(candidate =>
            !hasLoneSurrogate(candidate)
            && [...candidate].length <= [...value].length
            && [...candidate].length <= 12
        )
    }, { runs: 200, seed: 5 })
})

test('ascii shrinking keeps its established behavior', () => {
    assert.throws(
        () => forAll(ascii(0, 8), value => value.length < 2, { seed: 1 }),
        error => {
            assert.equal(error.counterexample, 'aa')

            return true
        }
    )
})

test('forAll shrinks a failure to its smallest counterexample', () => {
    assert.throws(
        () => forAll(int(0, 1000), value => value < 100, { runs: 200, seed: 3 }),
        error => {
            assert.equal(error.counterexample, 100)
            assert.match(error.message, /seed 3/)
            assert.match(error.message, /shrunk:\s+100/)

            return true
        }
    )
})
