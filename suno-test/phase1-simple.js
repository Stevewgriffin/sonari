#!/usr/bin/env node

/**
 * Phase 1: Discover Suno Integration
 *
 * This script will:
 * 1. Check if Suno has a public API or MCP endpoint
 * 2. Understand authentication requirements
 * 3. Document what tools are available
 * 4. Create a plan for backend integration
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = path.join(__dirname, '.suno-token.json');
const FINDINGS_FILE = path.join(__dirname, 'phase1-findings.txt');

console.log(`
╔═══════════════════════════════════════════════════╗
║  PHASE 1: SUNO INTEGRATION DISCOVERY             ║
║  What can the backend do with Suno?              ║
╚═══════════════════════════════════════════════════╝
`);

// QUESTION 1: What did you use in Claude.ai?
console.log(`📋 STEP 1: UNDERSTAND YOUR CURRENT SETUP

You successfully used Suno in Claude.ai by:
  1. Uploading a folder with song lyrics & prompts
  2. Claude read the files
  3. Claude submitted them to Suno
  4. Suno generated the songs

Questions:
  ❓ When you "connected suno in Claude connectors", did you:
     a) Install Suno as a connector in Claude.ai settings? (web interface)
     b) Set up Suno API credentials somewhere?
     c) Both?

  ❓ When Claude submitted to Suno, did it:
     a) Ask for your approval/sign-in?
     b) Use stored credentials automatically?
     c) You're not sure how it happened?

Please answer these so I know what auth method to use.
`);

// QUESTION 2: Check ground rules
console.log(`\n🔒 AUTHENTICATION & SECURITY

According to your ground rules:
  ✓ Call Suno's official MCP server directly
  ✓ Never use browser cookies or scraping
  ✓ You will sign in yourself in browser (once)
  ✓ Token stays on server, encrypted
  ✓ Never retry song generation automatically
  ✓ Never auto-buy credits

This means:
  → We need OAuth or API key from Suno
  → You approve access once
  → Backend stores token securely
  → Each song submission is deliberate
`);

// QUESTION 3: Actual discovery
console.log(`\n🔍 STEP 2: WHAT WE NEED TO FIND OUT

Before building Phase 2, I need to know:

1️⃣  AUTHENTICATION
   - Does Suno have:
     a) OAuth 2.0 flow? (most likely)
     b) API key / bearer token?
     c) Custom auth?
   - Where do we start? (authorization URL)

2️⃣  TOOLS AVAILABLE
   - create_song(lyrics, style) → song_id
   - get_song_status(song_id) → status, links
   - download_song(song_id) → audio file
   - list_my_songs() → all songs
   - Others?

3️⃣  RESPONSE FORMAT
   - What does a successful song creation return?
   - How long does generation take?
   - What status values are possible?
   - Can we download audio or just stream?

4️⃣  LIMITS & COSTS
   - How many credits per song?
   - How many credits per download?
   - Rate limits? (songs per minute/hour/day)
   - Any quota we can query?

5️⃣  TOKENS
   - How long are tokens valid?
   - Can we refresh without signing in again?
   - What do we do when token expires?
`);

// What we'll do
console.log(`\n🛠️  STEP 3: NEXT STEPS

Once you answer the questions above, I will:

📍 Build a small test that:
  1. Opens Suno sign-in page (you approve in browser)
  2. We capture the token
  3. We store it encrypted
  4. We test token refresh
  5. We call create_song with test data
  6. We check status (without regenerating)
  7. We report findings: credits used, limits, capabilities

✋ I will NOT:
  - Actually download the song (ask permission first)
  - Commit code to main (test only)
  - Deploy anything
  - Risk your credits

Then you review and say "GO" for Phase 2 (production integration).
`);

// Create findings template
const findings = `PHASE 1 FINDINGS - FILL IN BELOW
════════════════════════════════════════════════════

QUESTION 1: How did you set up Suno in Claude?
Answer: [ ]

QUESTION 2: Authentication method
  - OAuth? API key? Other?
Answer: [ ]

QUESTION 3: Available tools
  - create_song ✓
  - get_song_status ✓
  - download_song? [ ]
  - Others? [ ]
Answer: [ ]

QUESTION 4: Response from create_song
  - Returns song_id? [ ]
  - Returns status URL? [ ]
  - Returns audio URL? [ ]
Answer: [ ]

QUESTION 5: Limits
  - Credits per song: [ ]
  - Credits per download: [ ]
  - Rate limit: [ ]
Answer: [ ]

═══════════════════════════════════════════════════
`;

fs.writeFileSync(FINDINGS_FILE, findings);
console.log(`\n📄 Created: phase1-findings.txt`);
console.log(`   Open it and fill in your answers\n`);

// Summary
console.log(`
📝 ACTION REQUIRED:

1. Answer the 5 questions above (in FINDINGS or just reply)
2. I need to know what authentication Suno actually uses
3. Then I can build the real test

Ready? Reply with:
  - Answers to the questions, OR
  - Link to Suno's API docs, OR
  - Details about how the Claude.ai connector works
`);
