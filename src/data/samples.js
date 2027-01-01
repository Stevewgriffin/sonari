/**
 * Sample Song Cards for the public site.
 *
 * Everything here is PUBLIC. Never copy anything from an order: no customer song
 * link, lyrics, photo, email, date or order number. These cards know nothing about
 * orders and orders know nothing about them.
 *
 * Each part is set on its own, and a missing one is labelled on the page:
 *   title, greeting   text; `provisional: true` says they are placeholders
 *   lyrics            null, or the approved words, with a blank line between verses
 *   image             null, or { src, alt }
 *   audio             null, or { src }, an MP3 file on this site
 * How to add each one: docs/sample-cards.md
 */
export const SAMPLES = [
  {
    slug: 'remembrance', occasion: 'Remembrance', cover: 'cloth', provisional: false,
    title: 'Dog Gone It, Dad', recipient: 'Frank',
    greeting: { heading: 'For Frank', message: 'Some people stay with us in the smallest things: a turn of phrase, a familiar laugh, a tune in the kitchen.\n\nThis song is for remembering.', from: 'With love and gratitude' },
    lyrics: null, image: null, audio: null,
  },
  {
    slug: 'anniversary', occasion: 'Anniversary', cover: 'paper', provisional: true,
    title: 'I’d Choose You Again', recipient: 'the one beside you',
    greeting: { heading: 'All these years', message: 'If the first day came around again, I know exactly where I would be standing.\n\nHappy anniversary.', from: 'Always yours' },
    lyrics: null, image: null, audio: null,
  },
  {
    slug: 'recognition', occasion: 'Professional recognition', cover: 'leather', provisional: true,
    title: 'The Legacy You Leave', recipient: 'a leader and mentor',
    greeting: { heading: 'With our thanks', message: 'You taught by example, and made room for other people to grow.\n\nThe work goes on, and so does what you gave it.', from: 'From all of us' },
    lyrics: null, image: null, audio: null,
  },
  {
    slug: 'valentine', occasion: 'Valentine’s Day', cover: 'linen', provisional: true,
    title: 'Still My Favorite', recipient: 'my valentine',
    greeting: { heading: 'Of all the people', message: 'In every room, on every ordinary day, you are still my favorite.\n\nHappy Valentine’s Day.', from: 'With all my love' },
    lyrics: null, image: null, audio: null,
  },
]

/** What a card still needs, in plain words. */
export const stillToCome = ({ lyrics, image, audio }) =>
  [!image && 'photo', !audio && 'audio', !lyrics && 'lyrics'].filter(Boolean)
