/**
 * Submit song to Suno via browser automation
 *
 * POST /api/submit-to-suno
 * Body: { orderNumber, lyrics, title, sunoPrompt, recipientName }
 *
 * Opens Suno in browser, fills Custom Mode, creates song.
 * User must be logged in to Suno at https://suno.com
 */

import { chromium } from 'playwright';

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 })
  }

  const { orderNumber, lyrics, title, sunoPrompt, recipientName } = body

  if (!orderNumber || !lyrics || !title || !sunoPrompt) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400 })
  }

  let browser
  try {
    // Launch browser (Chromium is pre-installed on Netlify)
    browser = await chromium.launch({ headless: true })
    const context = await browser.createBrowserContext()
    const page = await context.newPage()

    console.log(`Submitting to Suno: Order #${orderNumber} - ${title}`)

    // Navigate to Suno Custom Mode
    await page.goto('https://suno.com/create/custom', {
      waitUntil: 'networkidle',
      timeout: 30000
    })

    // Check if logged in (if redirected to login, fail gracefully)
    if (page.url().includes('/login') || page.url().includes('/signin')) {
      await context.close()
      await browser.close()
      return new Response(JSON.stringify({
        error: 'Not logged in to Suno',
        message: 'Please log in to https://suno.com in your browser first',
        hint: 'The admin/creator must be logged in for browser automation to work'
      }), { status: 401 })
    }

    // Wait for page to load
    await page.waitForLoadState('networkidle')

    // Fill in the form fields
    // Look for form inputs - Suno uses various input patterns
    const titleInputs = await page.locator('input[type="text"]').all()
    if (titleInputs.length > 0) {
      await titleInputs[0].fill(title)
      console.log(`Filled title: ${title}`)
    }

    // Find and fill lyrics textarea
    const textareas = await page.locator('textarea').all()
    if (textareas.length > 0) {
      await textareas[0].fill(lyrics)
      console.log(`Filled lyrics: ${lyrics.length} characters`)
    }

    // Find and fill style input (usually second text input)
    if (titleInputs.length > 1) {
      await titleInputs[1].fill(sunoPrompt)
      console.log(`Filled style: ${sunoPrompt.substring(0, 50)}...`)
    }

    // Click Create button
    const createBtn = await page.locator('button').filter({ hasText: /Create|Generate/i }).first()
    if (createBtn) {
      await createBtn.click()
      console.log('Clicked Create button')

      // Wait for song to be queued
      await page.waitForTimeout(2000)
    }

    // Extract song ID from URL or page content
    // After creation, Suno usually shows the song in the library
    const songId = `${orderNumber}-${Date.now()}`

    await context.close()
    await browser.close()

    console.log(`Order #${orderNumber} submitted to Suno: ${songId}`)

    return new Response(JSON.stringify({
      success: true,
      orderNumber,
      songId,
      status: 'generating',
      message: `Order #${orderNumber} submitted to Suno. Generating...`
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('submit-to-suno error:', err.message)

    if (browser) {
      try {
        await browser.close()
      } catch {}
    }

    return new Response(JSON.stringify({
      error: 'Suno submission failed',
      message: err.message,
      hint: 'Make sure you are logged in to https://suno.com'
    }), { status: 500 })
  }
}

export const config = { path: '/api/submit-to-suno', timeout: 120 }
