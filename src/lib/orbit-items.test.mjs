import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { ORBIT_CARDS } from '../constants/client.ts'
import { tileCrop, tileSrc } from './orbit-items.ts'

const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../public')

test('every orbit screen has a square tile and a crop inside its screenshot', () => {
    for (const card of ORBIT_CARDS) {
        assert.ok(existsSync(resolve(publicDir, tileSrc(card).slice(1))), `${card.id} tile exists`)
        assert.ok(tileCrop(card) >= 0 && tileCrop(card) <= 1, `${card.id} crop`)
    }
})
