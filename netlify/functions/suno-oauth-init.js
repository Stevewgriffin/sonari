/**
 * Suno OAuth: Start sign-in flow
 *
 * GET /api/suno-oauth-init
 *
 * Opens Suno sign-in page so admin can authenticate via browser.
 * User signs in once, we capture and store the OAuth token.
 */

export default async (req) => {
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 })
  }

  // Check if we already have a stored token
  const sunoToken = process.env.SUNO_OAUTH_TOKEN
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

  // OAuth flow: redirect to Suno sign-in
  const clientId = process.env.SUNO_CLIENT_ID || 'your-client-id'
  const redirectUri = encodeURIComponent(`${process.env.URL || 'https://sonari-music-group.netlify.app'}/api/suno-oauth-callback`)
  const state = Math.random().toString(36).substring(7)

  const sunoAuthUrl = `https://app.suno.ai/api/auth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&state=${state}`

  return new Response(JSON.stringify({
    status: 'redirect-to-suno',
    message: 'Opening Suno sign-in...',
    authUrl: sunoAuthUrl,
    instructions: 'Sign in with your Suno account. You will be redirected back after approval.'
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config = { path: '/api/suno-oauth-init' }
