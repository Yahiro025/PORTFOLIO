// One requestAnimationFrame driver for every scroll- and frame-driven effect.
// All reads run before all writes, so a frame costs at most one layout instead of one per handler.

export interface FrameJob {
    read?: () => void
    write?: () => void
}

// One registration per request: a cancel handle only affects the registration it created.
interface Registration {
    cancelled: boolean
}

interface FrameEntry {
    job: FrameJob
    loop?: Registration
    once?: Registration
}

const once = new Map<FrameJob, Registration>()
const loops = new Map<FrameJob, Registration>()
let before: ((time: number) => boolean | void) | null = null
let raf = 0
// Jobs in the running frame whose write has not begun; repeats collapse instead of queueing a second run.
let inFlight: Map<FrameJob, FrameEntry> | null = null

const flush = (time: number) => {
    raf = 0
    let keepBefore = false

    try {
        try {
            keepBefore = before ? before(time) !== false : false
        } catch {}

        const frame = new Map<FrameJob, FrameEntry>()
        for (const [job, registration] of loops) frame.set(job, { job, loop: registration })
        for (const [job, registration] of once) {
            const entry = frame.get(job)
            if (entry) entry.once = registration
            else frame.set(job, { job, once: registration })
        }
        once.clear()
        inFlight = frame

        for (const entry of frame.values()) {
            try {
                entry.job.read?.()
            } catch {}
        }

        for (const entry of frame.values()) {
            frame.delete(entry.job)
            const active = (entry.loop && !entry.loop.cancelled) || (entry.once && !entry.once.cancelled)
            if (!active) continue
            try {
                entry.job.write?.()
            } catch {}
        }
    } finally {
        inFlight = null
        if (raf && !loops.size && !once.size && !keepBefore && !before) {
            cancelAnimationFrame(raf)
            raf = 0
        }
        if ((loops.size || once.size || keepBefore) && !raf) raf = requestAnimationFrame(flush)
    }
}

const schedule = () => {
    if (!raf) raf = requestAnimationFrame(flush)
}

// Runs a job once on the next frame; repeated requests within a frame collapse into one.
// Returns a cancel function that prevents this registration while it is still pending.
export const requestFrame = (job: FrameJob): (() => void) => {
    const entry = inFlight?.get(job)
    if (entry && ((entry.loop && !entry.loop.cancelled) || (entry.once && !entry.once.cancelled))) return () => {}

    const registration: Registration = { cancelled: false }
    once.set(job, registration)
    schedule()

    return () => {
        registration.cancelled = true
        if (once.get(job) === registration) once.delete(job)
    }
}

// Runs a job every frame until the returned stop function is called.
export const addLoop = (job: FrameJob): (() => void) => {
    const previous = loops.get(job)
    if (previous) previous.cancelled = true

    const registration: Registration = { cancelled: false }
    loops.set(job, registration)
    schedule()

    return () => {
        registration.cancelled = true
        if (loops.get(job) === registration) loops.delete(job)
    }
}

// Runs ahead of every frame's reads, e.g. smooth scrolling, so its scroll never lands after layout reads.
// Returning false lets the loop idle until something calls wakeFrame().
export const setBeforeFrame = (fn: ((time: number) => boolean | void) | null): void => {
    before = fn
    if (fn) schedule()
}

// Restarts an idled frame loop, e.g. when new input means the before-frame has work again.
export const wakeFrame = (): void => {
    schedule()
}
