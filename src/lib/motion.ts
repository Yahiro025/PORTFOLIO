export const clamp01 = (value: number): number => {
    if (!Number.isFinite(value) || value <= 0) return 0

    return value >= 1 ? 1 : value
}

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3)

export const easeInOutCubic = (t: number): number => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

export const smoothstep = (t: number): number => t * t * (3 - 2 * t)

export const normAngle = (angle: number): number => {
    if (!Number.isFinite(angle)) return 0

    let a = angle % (Math.PI * 2)
    if (a > Math.PI) a -= Math.PI * 2
    if (a < -Math.PI) a += Math.PI * 2

    return a === 0 ? 0 : a
}

export const prefersReducedMotion = (): boolean =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const finePointer = (): boolean =>
    typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

export const isSoftwareRenderer = (renderer: string): boolean =>
    /swiftshader|llvmpipe|software|basic render driver|mesa offscreen|subzero/i.test(renderer)

export const detectLowPower = (env: {
    reduced: boolean
    hardwareGpu: boolean
    cores?: number
    memoryGb?: number
    saveData?: boolean
}): boolean =>
    env.reduced
    || !env.hardwareGpu
    || (typeof env.cores === 'number' && env.cores > 0 && env.cores <= 2)
    || (typeof env.memoryGb === 'number' && env.memoryGb > 0 && env.memoryGb <= 2)
    || env.saveData === true

export const isLowPowerDevice = (): boolean => {
    if (typeof window === 'undefined') return false

    const nav = typeof navigator !== 'undefined'
        ? (navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } })
        : undefined

    return detectLowPower({
        reduced: prefersReducedMotion(),
        hardwareGpu: true,
        cores: nav?.hardwareConcurrency,
        memoryGb: nav?.deviceMemory,
        saveData: nav?.connection?.saveData
    })
}

// The full scroll choreography needs a mouse, room to breathe, and motion allowed.
export const richMotion = (): boolean =>
    finePointer() && !prefersReducedMotion() && !isLowPowerDevice() && window.innerWidth >= 768

// Progress of a tall scroll wrapper through its sticky reserve, 0 to 1.
export const pinProgress = (wrap: HTMLElement, rect: DOMRect = wrap.getBoundingClientRect()): number => {
    const reserve = rect.height - window.innerHeight

    return reserve > 0 ? clamp01(-rect.top / reserve) : rect.top < 0 ? 1 : 0
}

// Splits text into per-character spans, keeping whitespace as text nodes.
export const splitChars = (root: HTMLElement, className: string): HTMLSpanElement[] => {
    const existing = Array.from(root.querySelectorAll<HTMLSpanElement>(`.${className}`))
    if (existing.length) return existing

    const chars: HTMLSpanElement[] = []

    const walk = (node: Node) => {
        Array.from(node.childNodes).forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) {
                const text = child.nodeValue ?? ''
                const fragment = document.createDocumentFragment()

                for (const char of text) {
                    if (/\s/.test(char)) {
                        fragment.appendChild(document.createTextNode(char))
                        continue
                    }
                    const span = document.createElement('span')
                    span.className = className
                    span.textContent = char
                    fragment.appendChild(span)
                    chars.push(span)
                }
                child.parentNode?.replaceChild(fragment, child)
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                walk(child)
            }
        })
    }

    walk(root)

    return chars
}

// Splits text into per-word spans (far fewer DOM nodes than per-character spans).
export const splitWords = (root: HTMLElement, className: string): HTMLSpanElement[] => {
    const existing = Array.from(root.querySelectorAll<HTMLSpanElement>(`.${className}`))
    if (existing.length) return existing

    const words: HTMLSpanElement[] = []

    const walk = (node: Node) => {
        Array.from(node.childNodes).forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) {
                const text = child.nodeValue ?? ''
                const parts = text.split(/(\s+)/)
                const fragment = document.createDocumentFragment()

                for (const part of parts) {
                    if (!part) continue
                    if (/^\s+$/.test(part)) {
                        fragment.appendChild(document.createTextNode(part))
                        continue
                    }
                    const span = document.createElement('span')
                    span.className = className
                    span.textContent = part
                    fragment.appendChild(span)
                    words.push(span)
                }
                child.parentNode?.replaceChild(fragment, child)
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                walk(child)
            }
        })
    }

    walk(root)

    return words
}
