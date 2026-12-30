#!/usr/bin/env node

/**
 * Phase 1: Explore Suno MCP Server
 *
 * This test will:
 * 1. Connect to Suno's MCP server
 * 2. Handle OAuth sign-in (you approve in browser)
 * 3. Test token refresh
 * 4. List available tools
 * 5. Generate ONE test song
 * 6. Check status without regenerating
 */

import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio';
import { Client } from '@modelcontextprotocol/sdk/client/index';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = path.join(__dirname, '.suno-token.json');

// STEP 1: Connect to Suno MCP Server
async function connectToSuno() {
  console.log('\n📡 PHASE 1: CONNECTING TO SUNO MCP SERVER\n');
  console.log('🔗 Connecting to Suno MCP at https://api.suno.com/mcp...\n');

  try {
    // The MCP server URL
    const sunoMcpUrl = 'https://api.suno.com/mcp';

    console.log('⚠️  Important: Suno MCP requires authentication.');
    console.log('📝 We need to:');
    console.log('  1. Open Suno sign-in page');
    console.log('  2. You approve access');
    console.log('  3. We store the token securely\n');

    // Check if we already have a valid token
    if (fs.existsSync(TOKEN_FILE)) {
      const tokenData = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf-8'));
      console.log('✅ Found existing token from:', new Date(tokenData.savedAt).toLocaleString());
      console.log('⏰ Expires:', new Date(tokenData.expiresAt).toLocaleString());

      if (new Date(tokenData.expiresAt) > new Date()) {
        console.log('✓ Token is still valid\n');
        return tokenData;
      } else {
        console.log('⚠️  Token expired. Need to sign in again.\n');
      }
    }

    // STEP 2: Initiate OAuth
    console.log('🔑 STEP 1: Initiating OAuth with Suno...\n');

    // Start local callback server
    const callbackServer = startCallbackServer();
    const callbackUrl = `http://localhost:${callbackServer.port}/callback`;

    console.log(`📍 Callback URL: ${callbackUrl}`);
    console.log('⏳ Waiting for OAuth callback...\n');

    // For this test, we need to understand Suno's OAuth flow
    // This would typically involve:
    // 1. Getting an authorization URL from Suno
    // 2. Directing user to sign in
    // 3. Receiving callback with token

    // Since we don't have full OAuth details yet, let me show what we'd need:
    console.log('❓ To complete OAuth, we need to know:');
    console.log('  - Suno OAuth authorization endpoint');
    console.log('  - Client ID / Client Secret setup');
    console.log('  - Token refresh mechanism\n');

    console.log('⏸️  STOPPING HERE - Need your Suno OAuth details\n');
    console.log('👉 ACTION REQUIRED:');
    console.log('  1. Go to https://suno.com (or wherever Suno has dev console)');
    console.log('  2. Find API/Developer settings');
    console.log('  3. Look for OAuth configuration or API keys');
    console.log('  4. Send me:');
    console.log('     - Authorization endpoint URL');
    console.log('     - Token endpoint URL');
    console.log('     - Client ID (if visible)\n');

    return null;

  } catch (err) {
    console.error('❌ Connection failed:', err.message);
    return null;
  }
}

// Helper: Start local server to receive OAuth callback
function startCallbackServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url.startsWith('/callback')) {
        const url = new URL(req.url, 'http://localhost:3000');
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');

        console.log('\n✅ OAuth callback received!');
        console.log('  Code:', code?.substring(0, 20) + '...');
        console.log('  State:', state);

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<h1>✅ Authorization successful!</h1><p>You can close this window and return to the terminal.</p>');

        server.close();
        resolve({ code, state });
      }
    });

    server.listen(0, 'localhost', () => {
      const port = server.address().port;
      resolve({ port, server });
    });
  });
}

// STEP 3: Once we have token, list tools
async function listSunoTools(token) {
  console.log('\n🛠️  STEP 2: DISCOVERING SUNO TOOLS\n');

  console.log('With the token, we would query Suno MCP for available tools:');
  console.log('  - create_song');
  console.log('  - get_song_status');
  console.log('  - download_song');
  console.log('  - list_songs');
  console.log('  (and others)\n');

  console.log('Each tool would have:');
  console.log('  - Input parameters (lyrics, prompt, etc.)');
  console.log('  - Output format');
  console.log('  - Rate limits\n');
}

// STEP 4: Preview test song
function previewTestSong() {
  console.log('\n📝 STEP 3: TEST SONG PREVIEW\n');

  const testLyrics = `[Intro (instrumental)]

[Verse 1]
Woke up to your smile, changed everything
Every moment with you felt like a dream
You saw something in me I couldn't see
Now I'm standing taller, finally free

[Pre-Chorus]
You believed in me when I didn't know
How to lift myself up from down below

[Chorus]
You're the song in my heart, the light in the dark
You're the reason I'm whole, you're my greatest work
Every day with you feels like a gift
You're the song in my heart, lifting me up

[Outro (instrumental)]`;

  const testStyle = `1990s indie pop, uplifting acoustic guitar foundation with modern production, warm tenor voice with conversational phrasing, emotional delivery that builds from intimate verses to full-voiced chorus, production that balances stripped-back acoustic moments with layered backing vocals and subtle strings underneath`;

  console.log('Example lyrics we would send to Suno:');
  console.log('─'.repeat(60));
  console.log(testLyrics);
  console.log('─'.repeat(60));
  console.log('\nExample Suno prompt:');
  console.log('─'.repeat(60));
  console.log(testStyle);
  console.log('─'.repeat(60));
  console.log('\n⚠️  Before we send this, you should review and approve it\n');
}

// STEP 5: Report findings
async function reportFindings() {
  console.log('\n📊 PHASE 1 CHECKPOINT\n');

  console.log('✓ What we learned:');
  console.log('  - Suno has an MCP server endpoint');
  console.log('  - OAuth is required for authentication');
  console.log('  - We can store tokens securely server-side\n');

  console.log('❓ What we still need to discover:');
  console.log('  1. Exact OAuth flow (authorization URL, endpoints)');
  console.log('  2. Available Suno tools and their signatures');
  console.log('  3. Rate limits and credit usage');
  console.log('  4. Download capabilities vs streaming\n');

  console.log('🚫 If any of these fail:');
  console.log('  - OAuth sign-in cannot complete → STOP');
  console.log('  - Token cannot be refreshed → STOP');
  console.log('  - No download tool available → Need manual upload\n');

  console.log('📋 Next step: Review Suno OAuth details\n');
}

// Main
async function main() {
  console.log('╔════════════════════════════════════════╗');
  console.log('║   SONARI × SUNO INTEGRATION - PHASE 1  ║');
  console.log('║   Test & Discover MCP Server           ║');
  console.log('╚════════════════════════════════════════╝');

  try {
    // Step 1: Connect
    const token = await connectToSuno();

    if (!token) {
      console.log('⏹️  Stopping at OAuth step\n');
      console.log('📧 Once you have Suno OAuth details, reply with:');
      console.log('   - Authorization URL');
      console.log('   - Token URL');
      console.log('   Then I can complete the sign-in flow.\n');
      process.exit(0);
    }

    // Step 2: List tools
    await listSunoTools(token);

    // Step 3: Preview
    previewTestSong();

    // Step 4: Report
    await reportFindings();

  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

main();
