import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { CONTACT } from '@/constants/client'
import { requestFrame } from './frame'
import type { FrameJob } from './frame'

interface RangeSubscriber {
    job: FrameJob
    cancel: (() => void) | null
    active: boolean
    rootMargin: string
}

// One observer per root margin and one passive scroll listener for every range consumer.
const rangeSubscribers = new Map<Element, Set<RangeSubscriber>>()
const rangeObservers = new Map<string, IntersectionObserver>()
const rangeObserverUsers = new Map<string, number>()
let rangeScrollBound = false

const cancelRange = (subscriber: RangeSubscriber): void => {
    subscriber.cancel?.()
    subscriber.cancel = null
}

const scheduleRange = (subscriber: RangeSubscriber): void => {
    if (!subscriber.active) return
    cancelRange(subscriber)
    subscriber.cancel = requestFrame(subscriber.job)
}

const onRangeScroll = (): void => {
    for (const subscribers of rangeSubscribers.values()) for (const subscriber of subscribers) scheduleRange(subscriber)
}

const observerFor = (rootMargin: string): IntersectionObserver => {
    const existing = rangeObservers.get(rootMargin)
    if (existing) return existing
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            const subscribers = rangeSubscribers.get(entry.target)
            if (!subscribers) continue
            for (const subscriber of subscribers) {
                if (subscriber.rootMargin !== rootMargin) continue
                subscriber.active = entry.isIntersecting
                if (entry.isIntersecting) scheduleRange(subscriber)
                else cancelRange(subscriber)
            }
        }
    }, { rootMargin })
    rangeObservers.set(rootMargin, observer)

    return observer
}

const bindRangeScroll = (): void => {
    if (rangeScrollBound) return
    window.addEventListener('scroll', onRangeScroll, { passive: true })
    rangeScrollBound = true
}

const unbindRangeScroll = (): void => {
    if (!rangeScrollBound || rangeSubscribers.size > 0) return
    window.removeEventListener('scroll', onRangeScroll)
    rangeScrollBound = false
}

export const useRangeObserver = (ref: RefObject<Element | null>, job: FrameJob, rootMargin = '0px'): void => {
    const jobRef = useRef(job)
    jobRef.current = job

    useEffect(() => {
        const element = ref.current
        if (!element || typeof IntersectionObserver === 'undefined') return
        const subscriber: RangeSubscriber = {
            job: {
                read: () => jobRef.current.read?.(),
                write: () => jobRef.current.write?.()
            },
            cancel: null,
            active: false,
            rootMargin
        }
        let subscribers = rangeSubscribers.get(element)
        if (!subscribers) {
            subscribers = new Set()
            rangeSubscribers.set(element, subscribers)
        }
        subscribers.add(subscriber)
        bindRangeScroll()
        const observer = observerFor(rootMargin)
        rangeObserverUsers.set(rootMargin, (rangeObserverUsers.get(rootMargin) ?? 0) + 1)
        observer.observe(element)

        return () => {
            subscriber.active = false
            cancelRange(subscriber)
            subscribers.delete(subscriber)
            let observed = false
            for (const other of subscribers) if (other.rootMargin === rootMargin) observed = true
            if (!observed) observer.unobserve(element)
            const users = (rangeObserverUsers.get(rootMargin) ?? 1) - 1
            if (users > 0) {
                rangeObserverUsers.set(rootMargin, users)
            } else {
                rangeObserverUsers.delete(rootMargin)
                observer.disconnect()
                rangeObservers.delete(rootMargin)
            }
            if (subscribers.size === 0) rangeSubscribers.delete(element)
            unbindRangeScroll()
        }
    }, [ref, rootMargin])
}

export interface ManilaClock {
    date: string
    label: string
    offset: string
    dateTime: string
    year: string
}

const TIME_ZONE = CONTACT.timeZone
const clockFormat = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
    timeZoneName: 'shortOffset'
})
const displayDateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: TIME_ZONE
})
const numericDateFormat = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: TIME_ZONE
})

const readManilaTime = (now = new Date()): ManilaClock => {
    const parts = clockFormat.formatToParts(now)
    const hour = parts.find(part => part.type === 'hour')?.value ?? '00'
    const minute = parts.find(part => part.type === 'minute')?.value ?? '00'
    const offset = parts.find(part => part.type === 'timeZoneName')?.value ?? ''
    const dateParts = numericDateFormat.formatToParts(now)
    const day = dateParts.find(part => part.type === 'day')?.value ?? '01'
    const month = dateParts.find(part => part.type === 'month')?.value ?? '01'
    const year = dateParts.find(part => part.type === 'year')?.value ?? '2026'

    return {
        date: displayDateFormat.format(now),
        label: `${hour}:${minute}`,
        offset,
        dateTime: `${year}-${month}-${day}T${hour}:${minute}`,
        year
    }
}

// One shared minute timer and visibility subscription for every Manila clock consumer.
const manilaListeners = new Set<() => void>()
let manilaTimer: number | undefined
let manilaAlign: number | undefined
let manilaVisibilityBound = false

const notifyManila = (): void => {
    for (const listener of manilaListeners) listener()
}

const onManilaVisibility = (): void => {
    if (!document.hidden) notifyManila()
}

const stopManila = (): void => {
    if (manilaAlign !== undefined) {
        window.clearTimeout(manilaAlign)
        manilaAlign = undefined
    }
    if (manilaTimer !== undefined) {
        window.clearInterval(manilaTimer)
        manilaTimer = undefined
    }
    if (manilaVisibilityBound) {
        document.removeEventListener('visibilitychange', onManilaVisibility)
        manilaVisibilityBound = false
    }
}

const startManila = (): void => {
    if (manilaAlign !== undefined || manilaTimer !== undefined) return
    const now = new Date()
    const msToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds()
    manilaAlign = window.setTimeout(() => {
        manilaAlign = undefined
        notifyManila()
        if (manilaListeners.size > 0) manilaTimer = window.setInterval(notifyManila, 60_000)
    }, msToNextMinute)
    if (!manilaVisibilityBound) {
        document.addEventListener('visibilitychange', onManilaVisibility)
        manilaVisibilityBound = true
    }
}

const subscribeManila = (listener: () => void): (() => void) => {
    manilaListeners.add(listener)
    startManila()

    return () => {
        manilaListeners.delete(listener)
        if (manilaListeners.size === 0) stopManila()
    }
}

export const useManilaTime = (): ManilaClock | null => {
    const [time, setTime] = useState<ManilaClock | null>(null)

    useEffect(() => {
        const update = () => setTime(readManilaTime())
        update()

        return subscribeManila(update)
    }, [])

    return time
}
