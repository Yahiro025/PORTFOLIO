import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

import { addLoop, requestFrame, setBeforeFrame, wakeFrame } from './frame.ts'

// Deterministic RAF clock: frames only run when the test ticks them.
const createClock = () => {
    let time = 0
    let nextId = 1
    const queue = new Map()

    globalThis.requestAnimationFrame = callback => {
        const id = nextId++
        queue.set(id, callback)
        return id
    }
    globalThis.cancelAnimationFrame = id => queue.delete(id)

    return {
        tick(ms = 16) {
            time += ms
            const due = [...queue]
            queue.clear()
            for (const [, callback] of due) callback(time)
        },
        get pending() {
            return queue.size
        }
    }
}

let clock
const stops = []

beforeEach(() => {
    clock = createClock()
})

afterEach(() => {
    for (const stop of stops.splice(0)) stop()
    setBeforeFrame(null)
    while (clock.pending) clock.tick()
})

test('runs every read before any write', () => {
    const events = []
    stops.push(addLoop({ read: () => events.push('loop.read'), write: () => events.push('loop.write') }))
    requestFrame({ read: () => events.push('once.read'), write: () => events.push('once.write') })

    clock.tick()

    assert.deepEqual(events, ['loop.read', 'once.read', 'loop.write', 'once.write'])
})

test('does not write a loop stopped during the read phase', () => {
    const events = []
    let stop
    stop = addLoop({ read: () => stop(), write: () => events.push('stopped.write') })
    stops.push(stop)
    requestFrame({ write: () => events.push('survivor.write') })

    clock.tick()

    assert.deepEqual(events, ['survivor.write'])
    assert.equal(clock.pending, 0)
})

test('isolates throwing jobs and keeps loops alive', () => {
    const events = []
    stops.push(
        addLoop({
            read: () => {
                throw new Error('read boom')
            },
            write: () => events.push('loop.write')
        })
    )
    requestFrame({
        read: () => {
            throw new Error('once read boom')
        },
        write: () => events.push('once.write')
    })

    clock.tick()
    assert.deepEqual(events, ['loop.write', 'once.write'])

    clock.tick()
    assert.deepEqual(events, ['loop.write', 'once.write', 'loop.write'])
})

test('isolates a throwing before-frame', () => {
    const events = []
    setBeforeFrame(() => {
        throw new Error('before boom')
    })
    stops.push(addLoop({ write: () => events.push('loop.write') }))

    clock.tick()

    assert.deepEqual(events, ['loop.write'])
})

test('requestFrame returns a cancel that prevents pending work', () => {
    const events = []
    const cancel = requestFrame({ write: () => events.push('write') })
    cancel()

    clock.tick()

    assert.deepEqual(events, [])
})

test('cancels a pending one-shot job before its write', () => {
    const events = []
    let cancel
    cancel = requestFrame({ write: () => events.push('cancelled') })
    requestFrame({ read: () => cancel() })

    clock.tick()

    assert.deepEqual(events, [])
})

test('drains one-shot jobs after a single frame', () => {
    let runs = 0
    requestFrame({ write: () => runs++ })

    clock.tick()
    clock.tick()

    assert.equal(runs, 1)
    assert.equal(clock.pending, 0)
})

test('stops requesting frames once loops stop', () => {
    const stop = addLoop({ write: () => {} })
    clock.tick()

    stop()
    clock.tick()
    assert.equal(clock.pending, 0)

    clock.tick()
    assert.equal(clock.pending, 0)
})

test('idles the before-frame until wakeFrame', () => {
    let active = false
    let calls = 0
    setBeforeFrame(() => {
        calls++
        return active
    })

    clock.tick()
    assert.equal(calls, 1)

    clock.tick()
    assert.equal(calls, 1)
    assert.equal(clock.pending, 0)

    active = true
    wakeFrame()
    clock.tick()
    assert.equal(calls, 2)
})

test('schedules work requested during a frame for the next frame', () => {
    const events = []
    requestFrame({
        read: () => requestFrame({ write: () => events.push('nested') })
    })

    clock.tick()
    assert.deepEqual(events, [])

    clock.tick()
    assert.deepEqual(events, ['nested'])
})

test('keeps surviving writes when a loop write throws', () => {
    const events = []
    stops.push(
        addLoop({
            write: () => {
                throw new Error('write boom')
            }
        })
    )
    stops.push(addLoop({ write: () => events.push('survivor.write') }))

    clock.tick()
    assert.deepEqual(events, ['survivor.write'])

    clock.tick()
    assert.deepEqual(events, ['survivor.write', 'survivor.write'])
})

test('keeps running frames while before returns true', () => {
    let calls = 0
    setBeforeFrame(() => {
        calls++
        return true
    })

    clock.tick()
    assert.equal(calls, 1)
    assert.equal(clock.pending, 1)

    clock.tick()
    assert.equal(calls, 2)
})

test('schedules a frame as soon as a loop is added', () => {
    stops.push(addLoop({ write: () => {} }))

    assert.equal(clock.pending, 1)
})

test('reuses a one-shot job after cancel', () => {
    const events = []
    const job = { write: () => events.push('write') }
    const cancel = requestFrame(job)
    cancel()
    requestFrame(job)

    clock.tick()

    assert.deepEqual(events, ['write'])
})

test('reuses a loop after stop', () => {
    const events = []
    const job = { write: () => events.push('write') }
    const stop = addLoop(job)
    stop()
    stops.push(addLoop(job))

    clock.tick()

    assert.equal(events.length, 1)
})

test('runs the before-frame before any read', () => {
    const events = []
    setBeforeFrame(() => events.push('before'))
    requestFrame({ read: () => events.push('read') })

    clock.tick()

    assert.deepEqual(events, ['before', 'read'])
})

test('does not write a loop stopped during the write phase', () => {
    const events = []
    let stop
    stops.push(
        addLoop({
            write: () => {
                events.push('stopper.write')
                stop()
            }
        })
    )
    stop = addLoop({ write: () => events.push('stopped.write') })
    stops.push(stop)

    clock.tick()

    assert.deepEqual(events, ['stopper.write'])
})

test('stale one-shot cancel does not cancel a newer registration', () => {
    const events = []
    const job = { write: () => events.push('write') }
    const cancel = requestFrame(job)
    cancel()
    requestFrame(job)
    cancel()

    clock.tick()

    assert.deepEqual(events, ['write'])
})

test('stale loop stop does not kill a newer registration', () => {
    const events = []
    const job = { write: () => events.push('write') }
    const stop = addLoop(job)
    stop()
    stops.push(addLoop(job))
    stop()

    clock.tick()

    assert.equal(events.length, 1)
})

test('collapses a re-request during its own read into the current frame', () => {
    const events = []
    let requested = false
    const job = {
        read: () => {
            if (requested) return
            requested = true
            requestFrame(job)
        },
        write: () => events.push('write')
    }
    requestFrame(job)

    clock.tick()
    assert.deepEqual(events, ['write'])

    clock.tick()
    assert.deepEqual(events, ['write'])
})

test('collapses a re-request from another job before its write begins', () => {
    const events = []
    const target = { write: () => events.push('target.write') }
    requestFrame({
        write: () => {
            events.push('requester.write')
            requestFrame(target)
        }
    })
    requestFrame(target)

    clock.tick()
    assert.deepEqual(events, ['requester.write', 'target.write'])

    clock.tick()
    assert.deepEqual(events, ['requester.write', 'target.write'])
})

test('schedules a re-request made after its write begins for the next frame', () => {
    const events = []
    const job = {
        write: () => {
            events.push('write')
            if (events.length === 1) requestFrame(job)
        }
    }
    requestFrame(job)

    clock.tick()
    assert.deepEqual(events, ['write'])

    clock.tick()
    assert.deepEqual(events, ['write', 'write'])
})

test('runs a job registered as both loop and once only once per frame', () => {
    let reads = 0
    let writes = 0
    const job = {
        read: () => reads++,
        write: () => writes++
    }
    stops.push(addLoop(job))
    requestFrame(job)

    clock.tick()
    assert.equal(reads, 1)
    assert.equal(writes, 1)

    clock.tick()
    assert.equal(reads, 2)
    assert.equal(writes, 2)
})

test('re-registers after cancelling its in-flight one-shot', () => {
    const events = []
    let cancel
    const job = {
        read: () => {
            if (!cancel) return
            cancel()
            cancel = null
            requestFrame(job)
        },
        write: () => events.push('write')
    }
    cancel = requestFrame(job)

    clock.tick()
    assert.deepEqual(events, [])

    clock.tick()
    assert.deepEqual(events, ['write'])
})

test('writes once per frame through the loop when the merged once registration is cancelled', () => {
    let writes = 0
    let cancel
    const job = {
        read: () => cancel(),
        write: () => writes++
    }
    stops.push(addLoop(job))
    cancel = requestFrame(job)

    clock.tick()
    assert.equal(writes, 1)

    clock.tick()
    assert.equal(writes, 2)
})

test('does not write a loop registration superseded and stopped in the same frame', () => {
    const events = []
    const job = { write: () => events.push('write') }
    stops.push(addLoop(job))
    requestFrame({
        read: () => {
            const stop = addLoop(job)
            stop()
        }
    })

    clock.tick()

    assert.deepEqual(events, [])
    assert.equal(clock.pending, 0)
})

test('cancels a frame that only a cancelled same-frame request scheduled', () => {
    requestFrame({
        read: () => {
            const cancel = requestFrame({ write: () => {} })
            cancel()
        }
    })

    clock.tick()

    assert.equal(clock.pending, 0)
})

test('keeps a frame woken during a flush', () => {
    setBeforeFrame(() => false)
    requestFrame({ write: () => wakeFrame() })

    clock.tick()

    assert.equal(clock.pending, 1)
})
