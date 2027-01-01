/**
 * Admin access. Netlify signs the visitor in and sets `context.user`, which
 * can't be forged with headers. Only members of the site's Netlify team can sign in.
 */
import { redirectToSignIn } from '@netlify/access'
import { json } from './runtime.js'

const hostOf = (url) => { try { return new URL(url).host } catch { return null } }

/** Wrap an API handler so only a signed-in admin, using our own pages, can reach it. */
export const adminOnly = (handler) => async (req, context) => {
  if (!context?.user) return json({ code: 'signed_out', error: 'Please sign in again. Reload this page to continue.' }, 401)
  // Browsers send Origin with every POST, so another site can't act for the admin.
  if (req.method !== 'GET' && hostOf(req.headers.get('origin')) !== hostOf(req.url)) {
    return json({ error: 'This request did not come from the dashboard.' }, 403)
  }
  return handler(req, context)
}

/** Wrap a page so signed-out visitors go through Netlify sign-in and come back. */
export const adminPage = (handler) => (req, context) =>
  context?.user ? handler(req, context) : redirectToSignIn()
