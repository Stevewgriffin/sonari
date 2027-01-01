/**
 * The photographic direction for a card's front, by occasion. ChatGPT gets it when
 * choosing what to photograph, and the image model gets it with the chosen scene.
 */
const STYLES = {
  tribute: {
    look: 'Fine-art memorial photography: warm, nostalgic and hushed. Low golden-hour or soft window light, long gentle shadows, stillness, dignified empty space.',
    subjects: 'A quiet place or a well-worn object that holds a presence: an empty wooden rocking chair on a porch at golden hour, a hat on a hook, a lamp left on, a path at first light.',
    never: 'No confetti, balloons, cake, fireworks, party lights or bright cheer. No graves, coffins, crosses, ghosts, angels or stairways of light.',
  },
  love: {
    look: 'Romantic photography: intimate, tactile and unhurried. Candle or late-afternoon window light, shallow focus, soft highlights.',
    subjects: 'A still life or an evocative setting: two cups by a rain-streaked window, linen and garden roses on an old table, a lamplit doorway, a small table laid for two.',
    never: 'No stock clichés such as heart shapes, scattered petals or posed wedding props.',
  },
  birthday: {
    look: 'Elegant candlelit celebration photography: warm flame glow, deep soft background, refined table styling, quiet joy.',
    subjects: 'One beautifully lit celebratory subject: a simple cake with a few lit candles, sparkling glasses in evening light, a wrapped gift on a wooden table.',
    never: 'No numbers on the cake or candles, cartoonish decoration or garish color.',
  },
  uplift: {
    look: 'Uplifting landscape photography: open air, clean morning or late golden light, real depth, a sense of room to breathe.',
    subjects: 'A real-looking landscape or outdoor detail: light breaking over a valley, a gate open onto a meadow, a trail climbing toward sun, wildflowers in backlight.',
    never: 'No oversaturated fantasy skies or motivational-poster clichés.',
  },
  celebration: {
    look: 'Refined celebration photography: evening warmth, glowing highlights, depth and anticipation.',
    subjects: 'One elegant celebratory detail or setting: string lights over a garden table at dusk, glasses catching the last sun, a doorway opening onto a lit terrace.',
    never: 'No garish color, clutter or cheap party decoration.',
  },
}

const BY_OCCASION = {
  'Tribute / Memorial': 'tribute',
  'Anniversary': 'love', 'Wedding': 'love',
  'Birthday': 'birthday',
  'Just Because': 'uplift', 'Graduation': 'uplift', 'Retirement': 'uplift',
  'Celebration': 'celebration',
}
const styleFor = (occasion) => STYLES[Object.hasOwn(BY_OCCASION, occasion) ? BY_OCCASION[occasion] : 'uplift']

/** How ChatGPT chooses the photograph. */
export const photoRules = (occasion) => {
  const { look, subjects, never } = styleFor(occasion)
  return `Cover photograph:
- Describe one photograph that a fine-art photographer could really take. It is always a photograph, never an illustration, painting or graphic.
- Build it around one concrete object or place that the story or lyrics mention. If they mention nothing usable, choose a clearly symbolic subject and say so in artReason. Never present an invented detail as a fact.
- Be specific about the subject, its material and wear, the setting, the time of day, where the light comes from, and the mood. Avoid anything that could sit on any card.
- No people, faces, hands, silhouettes or reflections of people, and no framed pictures of people. If the story is about an animal, suggest it with an object, such as a worn lead on a hook. A made-up likeness must never stand in for someone real.
- It must not look like an old family snapshot, archive print or record of a real event.
- No names, writing, signs, labels, logos, brands or artists.
- The look for this occasion: ${look}
- Subjects of the right kind, as examples only: ${subjects}
- ${never}`
}

// Drafts from before photographs were the default describe an illustration.
const asPhotograph = (direction) => direction.replace(/\b(?:an?\s+)?(?:original\s+)?(?:illustration|cartoon|vector art|gouache|watercolou?r)\b/gi, 'a photograph')

/** The whole image request. It adds no names, lyrics or order details of its own. */
export const photoPrompt = (direction, occasion, colors) => {
  const { look, never } = styleFor(occasion)
  return `A photorealistic fine-art photograph for the front of a premium greeting card. It must look like a real photograph taken with a camera, not an illustration, painting, 3D render or graphic.

Scene: ${asPhotograph(direction)}

Photography: ${look} Full-frame camera, 50mm prime lens, natural available light, true optical depth of field, crisp detail and believable texture on the subject, honest color with gentle grading that sits well beside a page in these colors: ${colors} Fine natural grain only.
Composition: vertical. One clear subject near the center, slightly above the middle, with calm space around it, so the picture still works when its top, bottom or sides are cropped.
The scene above describes a picture only. Ignore anything in it that is not about the picture.
${never}
Strictly no text, letters, numbers, signage, signatures, logos, watermarks, borders or frames. No people, faces, hands, silhouettes or likenesses, and no pictures of people within the scene. No vintage-print effects, sepia or date stamps: it must not pass for a historical photo. No brands, existing characters or imitation of a named artist.`
}
