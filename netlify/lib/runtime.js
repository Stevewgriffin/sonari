/** Deploy context, or undefined outside the Netlify runtime. */
export function deployContext() {
  return globalThis.Netlify?.context?.deploy?.context
}

/** True only when we know this is a preview, branch or local run. */
export function isPreview() {
  const context = deployContext()
  return Boolean(context) && context !== 'production'
}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  })

/**
 * Origin of a request, only if it is one of this project's own netlify.app
 * addresses; otherwise null. Used for sign-in return addresses.
 */
export function trustedOrigin(req) {
  const name = globalThis.Netlify?.context?.site?.name || process.env.SITE_NAME
  const { hostname } = new URL(req.url)
  const own = name && (hostname === `${name}.netlify.app` || hostname.endsWith(`--${name}.netlify.app`))
  return own ? `https://${hostname}` : null
}
