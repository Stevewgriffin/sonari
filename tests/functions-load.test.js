/** A function importing a package that isn't installed answers every request with a bare 502. */
import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { test } from 'node:test'

const folder = new URL('../netlify/functions/', import.meta.url)

for (const file of await readdir(folder)) {
  test(`${file} loads`, async () => {
    assert.equal(typeof (await import(new URL(file, folder))).default, 'function')
  })
}
