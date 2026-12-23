import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'

import handler, { isAuthorized } from '../pages/api/refresh-github.ts'
import { ascii, forAll, int, mulberry32, oneOf, record, unicode } from './prop.test-helper.mjs'

const createMockResponse = () => ({
    statusCode: 0,
    body: undefined,
    headers: {},
    revalidatedPaths: [],
    revalidateImpl: async () => {},
    setHeader(name, value) {
        this.headers[name] = value
    },
    status(code) {
        this.statusCode = code
        return this
    },
    json(payload) {
        this.body = payload
        return this
    },
    async revalidate(path) {
        this.revalidatedPaths.push(path)
        return this.revalidateImpl(path)
    }
})

const forAllAsync = async (generate, predicate, runs = 200, seed = 1) => {
    for (let run = 0; run < runs; run++) {
        const value = generate(mulberry32(seed + run * 0x9e3779b9))

        try {
            await predicate(value)
        } catch (error) {
            error.message = `run ${run + 1}/${runs}: ${error.message}`
            throw error
        }
    }
}

const originalSecret = process.env.CRON_SECRET

afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = originalSecret
})

test('returns 401 when CRON_SECRET is not configured', async () => {
    delete process.env.CRON_SECRET

    const res = createMockResponse()
    await handler({ method: 'GET', headers: { authorization: 'Bearer anything' } }, res)

    assert.equal(res.statusCode, 401)
    assert.equal(res.revalidatedPaths.length, 0)
})

test('authorization compares full digests for any header and secret', () => {
    forAll(record({ secret: unicode(0, 24), header: unicode(0, 32) }), ({ secret, header }) => {
        assert.doesNotThrow(() => isAuthorized(header, secret))
        assert.equal(isAuthorized(header, secret), header === `Bearer ${secret}`)
        return true
    })
})

test('authorization never throws across lengths', () => {
    forAll(int(0, 512), length => {
        const secret = 's'.repeat(length)

        assert.equal(isAuthorized(`Bearer ${secret}`, secret), true)
        assert.equal(isAuthorized(`Bearer ${secret}x`, secret), false)
        assert.equal(isAuthorized(undefined, secret), false)
        return true
    })
})

test('authorization treats null bytes as ordinary bytes', () => {
    const secret = 'a\0b\0c'

    assert.equal(isAuthorized(`Bearer ${secret}`, secret), true)
    assert.equal(isAuthorized('Bearer a\0b\0d', secret), false)
    assert.doesNotThrow(() => isAuthorized('\0'.repeat(64), secret))
})

test('handler never throws and authorizes only an exact bearer digest', async () => {
    process.env.CRON_SECRET = 'test-secret'

    await forAllAsync(unicode(0, 32), async header => {
        const res = createMockResponse()
        await handler({ method: 'GET', headers: { authorization: header } }, res)

        if (header === 'Bearer test-secret') {
            assert.equal(res.statusCode, 200)
        } else {
            assert.equal(res.statusCode, 401)
            assert.equal(res.revalidatedPaths.length, 0)
        }
    })
})

test('non-GET methods return 405 without revalidating', async () => {
    process.env.CRON_SECRET = 'test-secret'

    await forAllAsync(oneOf('POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'), async method => {
        const res = createMockResponse()
        await handler({ method, headers: { authorization: 'Bearer test-secret' } }, res)

        assert.equal(res.statusCode, 405)
        assert.equal(res.headers.Allow, 'GET')
        assert.equal(res.revalidatedPaths.length, 0)
    })
})

test('revalidates the homepage once and returns 200 for a valid request', async () => {
    process.env.CRON_SECRET = 'test-secret'

    const res = createMockResponse()
    await handler({ method: 'GET', headers: { authorization: 'Bearer test-secret' } }, res)

    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.revalidatedPaths, ['/'])
})

test('500 responses hide the secret and the internal error message', async () => {
    const originalError = console.error
    console.error = () => {}

    try {
        await forAllAsync(record({ secret: ascii(1, 24), message: unicode(1, 24) }), async ({ secret, message }) => {
            const cronSecret = `cron-${secret}`
            const errorMessage = `boom-${message}`

            process.env.CRON_SECRET = cronSecret

            const res = createMockResponse()
            res.revalidateImpl = async () => {
                throw new Error(errorMessage)
            }

            await handler({ method: 'GET', headers: { authorization: `Bearer ${cronSecret}` } }, res)

            const serialized = JSON.stringify(res.body)
            assert.equal(res.statusCode, 500)
            assert.deepEqual(res.revalidatedPaths, ['/'])
            assert.equal(serialized.includes(cronSecret), false)
            assert.equal(serialized.includes(errorMessage), false)
        })
    } finally {
        console.error = originalError
    }
})
