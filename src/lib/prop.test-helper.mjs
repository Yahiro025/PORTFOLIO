// Zero-dependency deterministic property harness: Mulberry32 PRNG, generators,
// and delta-shrinking forAll. Defaults to 200 trials per property.
const UINT32 = 0x100000000
const STEP = 0x6d2b79f5

export const mulberry32 = seed => {
    let state = seed >>> 0

    return () => {
        state = (state + STEP) | 0
        let t = Math.imul(state ^ (state >>> 15), 1 | state)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

        return ((t ^ (t >>> 14)) >>> 0) / UINT32
    }
}

const generator = (generate, shrink = () => []) => {
    generate.shrink = shrink

    return generate
}

const formatValue = value => {
    if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value)
    try {
        return JSON.stringify(value) ?? String(value)
    } catch {
        return String(value)
    }
}

const fails = (predicate, value) => {
    try {
        return !predicate(value)
    } catch {
        return true
    }
}

const shrinkInt = (value, target) => {
    const out = []
    if (value === target) return out

    out.push(target)
    let delta = 2 ** Math.floor(Math.log2(Math.abs(value - target)))
    while (delta >= 1) {
        const candidate = value - Math.sign(value - target) * delta
        if (!out.includes(candidate)) out.push(candidate)
        delta = Math.floor(delta / 2)
    }

    return out
}

const shrinkFloat = (value, target) => {
    const out = []
    if (value === target) return out

    out.push(target)
    let delta = Math.abs(value - target)
    for (let depth = 0; depth < 64 && delta > 0; depth++) {
        delta /= 2
        const candidate = value - Math.sign(value - target) * delta
        if (candidate !== value && !out.includes(candidate)) out.push(candidate)
    }

    return out
}
export const int = (min, max) => {
    const target = Math.min(Math.max(0, min), max)

    return generator(
        rng => min + Math.floor(rng() * (max - min + 1)),
        value => shrinkInt(value, target).filter(candidate => candidate >= min && candidate <= max)
    )
}

export const float = (min, max) => {
    const target = Math.min(Math.max(0, min), max)

    return generator(
        rng => min + rng() * (max - min),
        value => shrinkFloat(value, target).filter(candidate => candidate >= min && candidate <= max)
    )
}

const codePointLength = value => [...value].length

const shrinkString = (value, shrinkChar) => {
    const chars = [...value]
    const out = []
    if (chars.length) out.push('')

    for (let size = Math.ceil(chars.length / 2); size >= 1; size = Math.floor(size / 2)) {
        for (let start = 0; start + size <= chars.length; start += size) {
            out.push([...chars.slice(0, start), ...chars.slice(start + size)].join(''))
        }
        if (size === 1) break
    }

    for (let index = 0; index < chars.length; index++) {
        const char = shrinkChar(chars[index])
        if (char !== chars[index]) out.push([...chars.slice(0, index), char, ...chars.slice(index + 1)].join(''))
    }

    return out
}

export const ascii = (minLength = 0, maxLength = 16) => generator(
    rng => {
        const length = minLength + Math.floor(rng() * (maxLength - minLength + 1))
        let out = ''
        for (let index = 0; index < length; index++) out += String.fromCharCode(32 + Math.floor(rng() * 95))

        return out
    },
    value => shrinkString(value, () => 'a').filter(candidate => codePointLength(candidate) >= minLength && codePointLength(candidate) <= maxLength)
)

const UNICODE_RANGES = [[0x20, 0x7e], [0xa0, 0x2fff], [0x3000, 0xd7ff], [0xe000, 0xfffd], [0x10000, 0x1faff]]

export const unicode = (minLength = 0, maxLength = 12) => generator(
    rng => {
        const length = minLength + Math.floor(rng() * (maxLength - minLength + 1))
        let out = ''
        for (let index = 0; index < length; index++) {
            const [low, high] = UNICODE_RANGES[Math.floor(rng() * UNICODE_RANGES.length)]
            out += String.fromCodePoint(low + Math.floor(rng() * (high - low + 1)))
        }

        return out
    },
    value => shrinkString(value, () => 'a').filter(candidate => codePointLength(candidate) >= minLength && codePointLength(candidate) <= maxLength)
)

export const oneOf = (...options) => generator(
    rng => options[Math.floor(rng() * options.length)],
    value => {
        const index = options.indexOf(value)

        return index > 0 ? options.slice(0, index) : []
    }
)

export const array = (element, minLength = 0, maxLength = 8) => generator(
    rng => {
        const length = minLength + Math.floor(rng() * (maxLength - minLength + 1))

        return Array.from({ length }, () => element(rng))
    },
    value => {
        const out = []
        if (value.length > minLength) {
            out.push(value.slice(0, minLength))
            for (let size = Math.ceil(value.length / 2); size >= 1; size = Math.floor(size / 2)) {
                for (let start = 0; start + size <= value.length; start += size) {
                    const candidate = [...value.slice(0, start), ...value.slice(start + size)]
                    if (candidate.length >= minLength) out.push(candidate)
                }
            }
        }

        value.forEach((item, index) => {
            for (const shrunk of element.shrink(item)) {
                out.push([...value.slice(0, index), shrunk, ...value.slice(index + 1)])
            }
        })

        return out
    }
)

export const record = shape => {
    const keys = Object.keys(shape)

    return generator(
        rng => Object.fromEntries(keys.map(key => [key, shape[key](rng)])),
        value => keys.flatMap(key => shape[key].shrink(value[key]).map(shrunk => ({ ...value, [key]: shrunk })))
    )
}

const shrink = (gen, predicate, value) => {
    let best = value
    const seen = new Set([formatValue(best)])

    for (let step = 0; step < 1000; step++) {
        const next = gen.shrink(best).find(candidate => {
            const key = formatValue(candidate)
            if (seen.has(key)) return false
            seen.add(key)

            return fails(predicate, candidate)
        })
        if (next === undefined) break
        best = next
    }

    return best
}

export const forAll = (gen, predicate, { runs = 200, seed = 1 } = {}) => {
    for (let run = 0; run < runs; run++) {
        const rng = mulberry32(seed + run * 0x9e3779b9)
        const value = gen(rng)
        if (!fails(predicate, value)) continue

        const counterexample = shrink(gen, predicate, value)
        const error = new Error(
            `forAll failed on run ${run + 1}/${runs} (seed ${seed})\n`
            + `  original: ${formatValue(value)}\n`
            + `  shrunk:   ${formatValue(counterexample)}`
        )
        error.seed = seed
        error.run = run
        error.original = value
        error.counterexample = counterexample
        throw error
    }
}
