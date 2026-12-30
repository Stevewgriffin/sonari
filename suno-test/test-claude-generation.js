#!/usr/bin/env node

/**
 * Test: Form Submission → Claude Generation
 *
 * This runs a test form submission through Claude and shows:
 * 1. The brief Claude receives
 * 2. The lyrics Claude generates
 * 3. The title Claude generates
 * 4. The Suno prompt Claude generates
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load test data
const testSubmission = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-submission.json'), 'utf-8'));

// Copy the system prompt and helper functions from analyze-submission.js
const ERAS = [
  { start: 1922, end: 1935, label: 'Big Band / Swing era', hint: 'big band, swing, early jazz, WWII ballads, crooners' },
  { start: 1936, end: 1945, label: 'Early Rock & Roll era', hint: 'early rock and roll, doo-wop, Sinatra-style crooners' },
  { start: 1946, end: 1955, label: 'British Invasion / Motown era', hint: 'Motown, folk, early rock, Beatles, soul' },
  { start: 1956, end: 1965, label: 'Classic Rock era', hint: 'classic rock, country rock, soft rock, disco' },
  { start: 1966, end: 1975, label: 'Power Ballad / Arena Rock era', hint: 'arena rock, new wave, early hip hop, synthpop, power ballads' },
  { start: 1976, end: 1985, label: 'Alt & Grunge era', hint: 'alternative, grunge, R&B, country crossover' },
  { start: 1986, end: 1995, label: 'Post-Millennial Mix', hint: 'pop punk, pop country, hip hop, emo, early EDM' },
  { start: 1996, end: 2010, label: 'Streaming Age', hint: 'indie pop, trap, country-pop, bedroom pop' },
];

const VOCAL_DESCRIPTORS = {
  'Pop Clarity & Brightness': 'clear bright soprano with light airy tone, conversational intimate phrasing like she is singing directly to one person, crisp articulation on every word, youthful emotional openness, melodic lines that feel naturally spoken rather than performed, subtle breath between phrases for intimacy, production that is clean and modern with acoustic guitar or piano forward, dynamic restraint in verses opening up fully in chorus, voice that feels like a friend not a performer',
};

const DRIVER_LABEL = {
  ambition: 'Ambition — driven by achieving things and moving toward their goals',
  approval: 'Approval — driven by people, belonging, being loved, being accepted',
  appetite: 'Appetite — driven by enjoying life, experiences, pleasures, the good things',
};

function eraFromDecade(birthDecade) {
  if (!birthDecade) return null;
  const decadeStart = parseInt(String(birthDecade).slice(0, 4), 10);
  if (Number.isNaN(decadeStart)) return null;
  const formativeStart = decadeStart + 17;
  const formativeEnd = decadeStart + 25;
  const midpoint = Math.floor((formativeStart + formativeEnd) / 2);
  const match = ERAS.find(e => midpoint >= e.start && midpoint <= e.end);
  return {
    formativeStart,
    formativeEnd,
    label: match?.label || null,
    hint: match?.hint || null,
  };
}

function buildBrief(order) {
  const era = eraFromDecade(order.birthDecade);
  const driverLabel = DRIVER_LABEL[order.driver] || order.driver || '—';
  const vocalDescriptor = VOCAL_DESCRIPTORS[order.vocalStyle] || '';

  const brief = [
    `# Recipient brief`,
    ``,
    `**Recipient:** ${order.recipientName || '—'}`,
    `**Relationship to giver:** ${order.relationship || '—'}`,
    `**Occasion:** ${order.occasion || '—'}`,
    `**Gender:** ${order.gender === 'm' ? 'male' : order.gender === 'f' ? 'female' : '—'}`,
    `**Birth decade:** ${order.birthDecade || '—'}`,
    order.birthDate ? `**Exact birth date:** ${order.birthDate}` : null,
    era ? `**Formative music years:** ${era.formativeStart}–${era.formativeEnd}${era.label ? ` (${era.label})` : ''}${era.hint ? ` — typical sound: ${era.hint}` : ''}` : null,
    ``,
    `## Who they are`,
    `**At their best:** ${order.atBest || '—'}`,
    `**Primary driver:** ${driverLabel}`,
    `**When life gets hard:** ${order.hardTimes || '—'}`,
    `**Unmistakably them:** ${order.signature || '—'}`,
    ``,
    `## Moments that matter`,
    `**A shared moment:** ${order.memory || '—'}`,
    `**A hard season / turning point:** ${order.hardSeason || '—'}`,
    `**What the giver wants them to know:** ${order.gratitude || '—'}`,
    ``,
    `## The sound the giver asked for`,
    `**Genre / style:** ${order.genre || '—'}`,
    `**Tempo:** ${order.tempo || '—'}`,
    order.vocalStyle ? `**Vocal style label (customer-facing, do not include in style string):** ${order.vocalStyle}` : null,
    vocalDescriptor ? `**Vocal descriptor (INCLUDE VERBATIM in the style string):** ${vocalDescriptor}` : null,
    ``,
    `## The gift`,
    `**Feeling to leave them with:** ${order.feeling || '—'}`,
    order.extras ? `**Anything else:** ${order.extras}` : null,
    `**From:** ${order.senderName || '—'}`,
  ].filter(Boolean).join('\n');

  return brief;
}

async function testGeneration() {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  TEST: Form Submission → Claude Generation                ║
║  Testing the full pipeline with realistic data             ║
╚════════════════════════════════════════════════════════════╝
`);

  // Step 1: Show the form data
  console.log(`\n📋 TEST FORM SUBMISSION:`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`Recipient: ${testSubmission.recipientName}`);
  console.log(`From: ${testSubmission.senderName} (${testSubmission.email})`);
  console.log(`Relationship: ${testSubmission.relationship}`);
  console.log(`Occasion: ${testSubmission.occasion}`);
  console.log(`Birth decade: ${testSubmission.birthDecade}`);
  console.log(`Vocal style: ${testSubmission.vocalStyle}`);
  console.log(`Genre: ${testSubmission.genre}`);
  console.log(`Tempo: ${testSubmission.tempo}`);
  console.log(`Feeling: ${testSubmission.feeling}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  // Step 2: Build the brief
  console.log(`📝 BRIEF CLAUDE RECEIVES:`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  const brief = buildBrief(testSubmission);
  console.log(brief);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  // Step 3: Call Claude
  console.log(`🤖 CALLING CLAUDE...`);

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(`❌ ERROR: ANTHROPIC_API_KEY not set`);
    console.error(`\nSet it with: export ANTHROPIC_API_KEY="sk-..."`);
    process.exit(1);
  }

  const SYSTEM_PROMPT = `You are a professional songwriter writing a deeply personal commissioned song for Sonari — a service that writes a one-of-a-kind song for one specific person, paid for by someone who loves them.

You will receive a brief describing the recipient. Your job is to return three things by calling the write_song tool: complete song lyrics, a title, and a Suno style string.

REQUIRED STRUCTURE — every Sonari song follows this shape, no exceptions:

1. [Intro (instrumental)]
2. [Verse 1]
3. [Pre-Chorus]
4. [Chorus]
5. [Verse 2]
6. [Pre-Chorus]
7. [Chorus]
8. [Verse 3]
9. [Pre-Chorus]
10. [Chorus]
11. [Outro (instrumental)]

The two instrumental sections contain no lyrics — put the bracketed tag on its own line with nothing after it. All three verses must be distinct; do not repeat Verse 1 as Verse 3. The pre-chorus can repeat across choruses or shift slightly as the song develops. Do NOT add a bridge. Section tags go on their own lines; no stage directions inside lyric lines.

LYRIC CONTENT — non-negotiable:
- Reference specific real moments and details from the brief, not generic sentiments. A real shared memory, a real hard season, a real piece of gratitude. Generic lines betray the gift.
- Reflect the recipient's dominant driver: if Ambition, celebrate what they have built and where they are going; if Approval, make them feel deeply seen and deeply belonging; if Appetite, celebrate the joy and richness they bring to life.
- Match the emotional tone to the gift intention the giver selected. Don't write a funeral dirge when they asked for celebration, and don't write fireworks when they asked for tender.

TITLE:
- Short, specific, memorable. Usually drawn from a key phrase in the chorus.

STYLE STRING for Suno:
- Combine, in one rich comma-separated production description: the recipient's formative sonic era, the requested genre, the requested tempo, and the full vocal descriptor provided in the brief. Write it as a single cohesive string Suno can read as a production direction. Do not mention any artist names.

Return your answer by calling the write_song tool.`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 4096,
        system: [
          { type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
        ],
        tools: [
          {
            name: 'write_song',
            description: 'Generate the complete song lyrics, title, and Suno style string for this recipient.',
            input_schema: {
              type: 'object',
              properties: {
                lyrics: { type: 'string', description: 'Complete song lyrics following the required 11-section structure.' },
                title: { type: 'string', description: 'Short, specific, memorable song title.' },
                style: { type: 'string', description: 'Single comma-separated Suno style string combining era, genre, tempo, and the full vocal descriptor verbatim.' },
              },
              required: ['lyrics', 'title', 'style'],
            },
          },
        ],
        tool_choice: { type: 'tool', name: 'write_song' },
        messages: [{ role: 'user', content: brief }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`❌ Claude API error: ${res.status}`);
      console.error(errText);
      process.exit(1);
    }

    const payload = await res.json();
    const toolUse = (payload.content || []).find(b => b.type === 'tool_use' && b.name === 'write_song');

    if (!toolUse) {
      console.error(`❌ No write_song tool use in response`);
      process.exit(1);
    }

    const { lyrics, title, style } = toolUse.input || {};

    if (!lyrics || !title || !style) {
      console.error(`❌ Incomplete song fields`);
      process.exit(1);
    }

    // Step 4: Show results
    console.log(`✅ CLAUDE GENERATED:\n`);

    console.log(`🎵 TITLE:`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(title);
    console.log(`\n`);

    console.log(`📝 LYRICS:`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(lyrics);
    console.log(`\n`);

    console.log(`🎼 SUNO PROMPT:`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(style);
    console.log(`\n`);

    // Step 5: Validation
    console.log(`✅ VALIDATION:`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`✓ Title: ${title.length} characters`);
    console.log(`✓ Lyrics: ${lyrics.split('\n').length} lines`);
    console.log(`✓ Has [Intro]: ${lyrics.includes('[Intro') ? 'YES' : 'NO'}`);
    console.log(`✓ Has [Verse 1]: ${lyrics.includes('[Verse 1') ? 'YES' : 'NO'}`);
    console.log(`✓ Has [Verse 2]: ${lyrics.includes('[Verse 2') ? 'YES' : 'NO'}`);
    console.log(`✓ Has [Verse 3]: ${lyrics.includes('[Verse 3') ? 'YES' : 'NO'}`);
    console.log(`✓ Has [Chorus]: ${lyrics.includes('[Chorus') ? 'YES' : 'NO'}`);
    console.log(`✓ Has [Pre-Chorus]: ${lyrics.includes('[Pre-Chorus') ? 'YES' : 'NO'}`);
    console.log(`✓ Has [Outro]: ${lyrics.includes('[Outro') ? 'YES' : 'NO'}`);
    console.log(`✓ Specific details mentioned: ${lyrics.includes('balcony') ? 'YES (balcony)' : 'Check manually'}`);
    console.log(`✓ Driver reflected (approval/belonging): ${lyrics.includes('seen') || lyrics.includes('belong') ? 'YES' : 'Check manually'}`);

    console.log(`\n📊 READY FOR NEXT STEP:`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`This is now ready to send to Suno with:`);
    console.log(`  - Lyrics: ${lyrics.substring(0, 50)}...`);
    console.log(`  - Title: ${title}`);
    console.log(`  - Prompt: ${style.substring(0, 80)}...`);
    console.log(`\n`);

  } catch (err) {
    console.error(`❌ Error:`, err.message);
    process.exit(1);
  }
}

testGeneration();
