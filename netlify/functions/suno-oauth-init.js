/**
 * Suno OAuth: Start sign-in flow
 *
 * GET /api/suno-oauth-init
 *
 * Opens Suno sign-in page so admin can authenticate.
 * User approves access once, we capture and store the token.
 */

export default async (req) => {
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 })
  }

  // Check if we already have a stored token
  const sunoToken = process.env.SUNO_REFRESH_TOKEN
  if (sunoToken) {
    return new Response(JSON.stringify({
      status: 'already-authorized',
      message: 'You are already connected to Suno.',
      nextStep: 'You can now create songs. Each approval will submit to Suno.'
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // OAuth flow starts here
  // For now, return instructions since we need Suno's OAuth endpoints
  return new Response(JSON.stringify({
    status: 'oauth-needed',
    message: 'Need to set up Suno OAuth',
    steps: [
      '1. Go to https://suno.com and sign in to your account',
      '2. Find your API credentials in Settings → Developer',
      '3. Copy your refresh token',
      '4. Add to Netlify: SUNO_REFRESH_TOKEN environment variable',
      '5. Return here and authenticate'
    ],
    nextUrl: 'https://suno.com/account/settings'
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config = { path: '/api/suno-oauth-init' }
