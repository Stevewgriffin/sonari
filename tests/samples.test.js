/** The public sample cards and what the consumer pages say. No network. */
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { test } from 'node:test'
import { OFFER, PRICE } from '../src/data/offer.js'
import { SAMPLES, stillToCome } from '../src/data/samples.js'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const PAGES = ['index.html', 'src/pages/Home.jsx', 'src/pages/Sample.jsx', 'src/pages/Commission.jsx', 'src/pages/Order.jsx', 'src/components/SiteFrame.jsx', 'src/components/SampleCover.jsx', 'src/data/samples.js', 'netlify/lib/card-page.js']

test('there are four different samples, each usable without its photo, lyrics or audio', () => {
  assert.deepEqual(SAMPLES.map(({ slug }) => slug), ['remembrance', 'anniversary', 'recognition', 'valentine'])
  assert.deepEqual(SAMPLES.map(({ title }) => title), ['Dog Gone It, Dad', 'I’d Choose You Again', 'The Legacy You Leave', 'Still My Favorite'])
  assert.equal(new Set(SAMPLES.map(({ cover }) => cover)).size, 4)
  for (const sample of SAMPLES) for (const text of [sample.recipient, sample.occasion, sample.greeting.heading, sample.greeting.message, sample.greeting.from]) assert.ok(text)
  assert.deepEqual(stillToCome({ image: {}, audio: null, lyrics: 'x' }), ['audio'])
})

test('samples hold nothing from an order and load nothing from elsewhere', async () => {
  const text = JSON.stringify(SAMPLES)
  assert.doesNotMatch(text, /[0-9a-f]{8}-[0-9a-f]{4}|SC-\d|@|https?:|suno|supabase|\/card\/|\/api\/|\b(19|20)\d\d\b/i)
  for (const { image, audio } of SAMPLES) for (const file of [image, audio]) if (file) assert.match(file.src, /^\/samples\/[\w-]+\.(webp|jpg|mp3)$/)
  for (const path of ['src/pages/Sample.jsx', 'src/components/SampleCover.jsx', 'src/data/samples.js']) assert.doesNotMatch(await read(path), /fetch\(|netlify\//)
})

test('the price is $19.99, written once, and beside each place to start', async () => {
  assert.equal(PRICE, '$19.99')
  assert.match(OFFER, /original personalized song and its digital Song Card/)
  for (const path of PAGES) assert.doesNotMatch(await read(path), /\$\d+(\.\d\d|\b(?![-']))/, path)
  const home = await read('src/pages/Home.jsx')
  assert.equal(home.match(/<Price \/>/g).length, 2)
  assert.match(await read('src/pages/Commission.jsx'), /\{PRICE\}[\s\S]*not charged when you send this form/)
})

test('general wording is for everyone, not only for partners', async () => {
  for (const path of PAGES) assert.doesNotMatch(await read(path), /(person|someone) you love/i, path)
})

test('text colors stay readable on every background they are used on', async () => {
  const css = await read('src/index.css')
  const color = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))[1]
  const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  assert.deepEqual(['night', 'deep', 'gold-dim', 'green', 'cream'].map(color), ['#faf6ee', '#e5d8bc', '#b28b45', '#244438', '#322820'])
  for (const text of ['cream', 'cream-dim', 'cream-muted', 'gold', 'green', 'orange']) for (const back of ['night', 'deep', 'warm', 'surface', 'gold-faint']) assert.ok(contrast(color(text), color(back)) >= 4.5, `${text} on ${back}: ${contrast(color(text), color(back))}`)
  for (const text of ['#ffffff', '#faf6ee', '#d9bd83']) assert.ok(contrast(text, color('green')) >= 4.5, text)
})

test('the commission form still sends the same answers to the same address', async () => {
  const form = await read('src/pages/Commission.jsx')
  assert.match(form, /fetch\('\/api\/submit-order'/)
  const fields = form.match(/const INITIAL = \{([\s\S]*?)\n\}/)[1].match(/^ {2}\w+(?=:)/gm).map((name) => name.trim())
  assert.deepEqual(fields, ['recipientName', 'relationship', 'gender', 'birthDecade', 'birthDate', 'occasion', 'atBest', 'driver', 'hardTimes', 'signature', 'memory', 'hardSeason', 'gratitude', 'vocalStyle', 'vocalGender', 'genre', 'tempo', 'feeling', 'extras', 'senderName', 'email'])
  assert.ok((await readdir(new URL('../src/components/IntakeForm', import.meta.url))).length >= 5)
})

test('the order review shows every answer the form asks for', async () => {
  const names = (await read('src/pages/Commission.jsx')).match(/const INITIAL = \{([\s\S]*?)\n\}/)[1].match(/^ {2}\w+(?=:)/gm).map((name) => name.trim())
  const labels = (await read('src/pages/Order.jsx')).match(/const LABELS = \{([\s\S]*?)\n\}/)[1]
  for (const name of names) assert.match(labels, new RegExp(`\\b${name}: '`), name)
})
