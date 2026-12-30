#!/usr/bin/env node

/**
 * Test: Call the real backend to generate song
 *
 * This tests the ACTUAL pipeline by calling the deployed
 * analyze-submission function, which has access to ANTHROPIC_API_KEY
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testSubmission = JSON.parse(fs.readFileSync(path.join(__dirname, 'test-submission.json'), 'utf-8'));

async function testViaBackend() {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║  TEST: Call Real Backend Function                         ║
║  Testing actual deployed pipeline                         ║
╚════════════════════════════════════════════════════════════╝
`);

  console.log(`\n📋 Test Submission:`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`Recipient: ${testSubmission.recipientName}`);
  console.log(`From: ${testSubmission.senderName}`);
  console.log(`Occasion: ${testSubmission.occasion}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  // The backend URL - use production or local dev
  const baseUrl = process.env.SONARI_URL || 'https://sonari-music-group.netlify.app';
  const functionUrl = `${baseUrl}/api/analyze-submission`;

  console.log(`🔗 Calling: ${functionUrl}\n`);
  console.log(`⏳ Waiting for Claude to generate...\n`);

  try {
    const res = await fetch(functionUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testSubmission),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`❌ Backend error: ${res.status}`);
      console.error(errText);
      process.exit(1);
    }

    const result = await res.json();
    const { lyrics, title, style } = result;

    if (!lyrics || !title || !style) {
      console.error(`❌ Incomplete response from backend`);
      console.error(JSON.stringify(result, null, 2));
      process.exit(1);
    }

    // Show results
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

    // Validation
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
    console.log(`✓ Specific detail (balcony): ${lyrics.toLowerCase().includes('balcony') ? 'YES' : 'Check manually'}`);
    console.log(`✓ Driver (approval): ${lyrics.toLowerCase().includes('seen') || lyrics.toLowerCase().includes('know') ? 'YES' : 'Check manually'}`);

    console.log(`\n📊 NEXT STEP:`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`Review the output above.`);
    console.log(`\n✅ Ready for Phase 2 if this looks good.`);
    console.log(`\n`);

  } catch (err) {
    console.error(`❌ Error:`, err.message);
    process.exit(1);
  }
}

testViaBackend();
