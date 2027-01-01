/**
 * The Song Card page. The admin preview and a recipient's link both use this, so
 * what is approved is what is received. Only a shared page adds buttons to pass its
 * link on. Its only scripts run those and the song player, and every piece of
 * customer or AI text is escaped.
 */
import { createHash } from 'node:crypto'
import { storageOrigin, storageReady } from './audio-store.js'
import { PALETTES, drawScene } from './card-design.js'

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char])

// A song's address ends after ten minutes. When that happens, or is about to, this
// asks for a new one and carries on from the same place. It never starts by itself.
const PLAYER_SCRIPT = `(() => {
const song = document.getElementById('song'), button = document.getElementById('play'), trouble = document.getElementById('trouble');
let loaded = Date.now(), renewing = false, failures = 0;
const old = () => Date.now() - loaded > 8 * 60000;
const label = () => { button.textContent = song.paused ? 'Play Your Song' : 'Pause'; };
function renew(play) {
  const at = song.currentTime;
  renewing = true;
  loaded = Date.now();
  song.addEventListener('loadedmetadata', () => {
    song.currentTime = at;
    renewing = false;
    if (play) song.play().catch(label);
  }, { once: true });
  song.load();
}
button.hidden = false;
button.addEventListener('click', () => {
  if (!song.paused) return song.pause();
  if (song.error) { trouble.hidden = true; failures = 0; return renew(true); }
  song.play().catch(() => {});
});
song.addEventListener('play', () => { label(); if (!renewing && old()) renew(true); });
song.addEventListener('pause', label);
song.addEventListener('seeking', () => { if (!renewing && old()) renew(!song.paused); });
song.addEventListener('timeupdate', () => { if (song.currentTime > 0 && !renewing) { failures = 0; trouble.hidden = true; } });
let wanted = false;
song.addEventListener('playing', () => { wanted = true; });
song.addEventListener('ended', () => { wanted = false; });
song.addEventListener('pause', () => { if (!song.error) wanted = false; });
song.addEventListener('error', () => {
  if (++failures <= 2) return renew(wanted);
  renewing = false;
  trouble.hidden = false;
  label();
});
})()`

// Passes on the address of this very page. It opens the visitor's own share sheet,
// mail or messages and never sends anything itself.
const SHARE_SCRIPT = `(() => {
const box = document.getElementById('pass'), said = document.getElementById('passed'), field = document.getElementById('address');
const link = location.origin + location.pathname, text = 'A song was written for you. Open the card here:';
document.getElementById('mail').href = 'mailto:?subject=' + encodeURIComponent('A song for you') + '&body=' + encodeURIComponent(text + '\\n\\n' + link);
document.getElementById('sms').href = 'sms:?&body=' + encodeURIComponent(text + ' ' + link);
document.getElementById('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link);
    said.textContent = 'Link copied.';
  } catch {
    field.value = link;
    field.hidden = false;
    field.focus();
    field.select();
    said.textContent = 'Copy the link shown here.';
  }
});
const share = document.getElementById('share');
if (navigator.share) {
  share.hidden = false;
  share.addEventListener('click', () => { navigator.share({ title: 'A song for you', url: link }).catch(() => {}); });
}
box.hidden = false;
})()`

/** Whether this card plays Sonari's own copy. If storage isn't set up, Suno's player is used. */
const isHosted = (view) => Boolean(view?.audio) && storageReady()
const scriptsOf = (view, shared) => [isHosted(view) && PLAYER_SCRIPT, shared && SHARE_SCRIPT].filter(Boolean)
const hashOf = (script) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`
// Nothing else can load, run or be sent, even if some text got past escaping.
const scriptRule = (scripts) => (scripts.length ? `script-src ${scripts.map(hashOf).join(' ')}; ` : '')
const csp = (view, shared) => `default-src 'none'; ${scriptRule(scriptsOf(view, shared))}${isHosted(view) ? `media-src 'self' ${storageOrigin()}; ` : ''}style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; frame-src https://suno.com; base-uri 'none'; form-action 'none'`

/**
 * @param {object} [view] the card being shown, if any
 * @param {boolean} [shared] whether it is open through its private link
 */
export const pageHeaders = (frame, view, shared) => ({
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': `${csp(view, shared)}; frame-ancestors ${frame}`,
})

export const artHeaders = {
  'Content-Type': 'image/webp',
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'",
}

/** Where a signed-in admin loads a card's picture and song from. */
export const adminUrls = (orderNumber, artId, audioId) => ({
  art: `/api/card-art?orderNumber=${orderNumber}&id=${artId}`,
  audio: `/api/card-audio?orderNumber=${orderNumber}&id=${audioId}`,
  download: `/api/card-audio?orderNumber=${orderNumber}&id=${audioId}&download=1`,
})

/** Send the browser to the song in storage. Never cached, so each visit is checked. */
export const toSong = (url) => new Response(null, {
  status: 302,
  headers: { Location: url, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' },
})

const FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Jost:wght@400;500&family=Pinyon+Script&display=swap'

const shell = (title, palette, body, style = '', view = null, shared = false) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp(view, shared)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<link rel="icon" type="image/webp" href="/brand/sonari-icon.webp">
<title>${title}</title>
<link rel="stylesheet" href="${FONTS}">
<style>
:root{--paper:${palette.paper};--ink:${palette.ink};--soft:${palette.soft};--accent:${palette.accent};--near:${palette.near};--glow:${palette.glow}}
*{box-sizing:border-box;margin:0}
html{-webkit-text-size-adjust:100%}
body{background:var(--paper);color:var(--ink);font:400 1.1875rem/1.65 Jost,'Segoe UI',sans-serif;overflow-wrap:break-word}
a{color:var(--accent);text-underline-offset:4px}
:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
${style}</style>
</head>
<body>${body}</body>
</html>`

const STYLE = `
.art{position:relative;aspect-ratio:4/5;max-height:78svh;width:100%;overflow:hidden;background:var(--near)}
.art svg,.art img{display:block;width:100%;height:100%;object-fit:cover}
.art::after{content:'';position:absolute;inset:14px;border:1px solid var(--glow);opacity:.75;pointer-events:none}
.inside{padding:2.75rem 1.5rem 2.5rem;max-width:38rem;margin:0 auto}
.photo .art{aspect-ratio:2/3;max-height:84svh}
.photo .art img{object-position:50% 42%}
.photo .art::after{display:none}
.photo .inside{position:relative;z-index:1;width:calc(100% - 2rem);margin-top:-4.5rem;padding:2.5rem 1.5rem 2.5rem;background:var(--paper)}
h1,h2{font-family:'Cormorant Garamond',Georgia,serif;font-weight:500;line-height:1.08;text-wrap:balance}
h1{font-size:clamp(2.6rem,11vw,4.25rem);letter-spacing:-.01em}
.for{margin-top:.9rem;color:var(--soft)}
.greeting{margin:2.75rem 0;padding:2.25rem 0;border:solid var(--accent);border-width:1px 0}
.greeting h2{font-size:2rem;margin-bottom:1.1rem;color:var(--accent)}
.greeting p{font:400 1.5rem/1.5 'Cormorant Garamond',Georgia,serif;white-space:pre-line}
.greeting p+p{margin-top:1.1rem}
.greeting .sign{margin-top:1.6rem;font-style:italic}
.script .greeting h2,.script .greeting .sign{font-family:'Pinyon Script','Snell Roundhand',cursive;font-weight:400;font-style:normal;line-height:1.25}
.script .greeting h2{font-size:2.75rem}
.script .greeting .sign{font-size:2.25rem}
.listen h2,.words h2{font-size:1.9rem;margin-bottom:1rem}
.listen iframe{display:block;width:100%;height:152px;border:0;border-radius:12px;background:var(--near)}
.listen p{margin-top:.8rem;font-size:1.0625rem}
.player{padding:1.5rem;background:var(--near);color:#fff}
.player button{display:block;width:100%;padding:1rem 1.25rem;border:0;background:var(--glow);color:var(--near);font:500 1.625rem/1.2 'Cormorant Garamond',Georgia,serif;cursor:pointer}
.player button[hidden],.player p[hidden]{display:none}
.player :focus-visible{outline-color:var(--glow)}
.player audio{display:block;width:100%;height:54px;margin-top:1rem}
.player a{color:var(--glow)}
.listen .get{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.25rem 1rem;margin-top:1rem}
.words{margin-top:3rem}
.verse{margin-top:1.9rem}
.verse h3{font:500 .9375rem/1.4 Jost,'Segoe UI',sans-serif;color:var(--soft);margin-bottom:.3rem}
.verse p{white-space:pre-line}
.pass{margin-top:3rem;font-size:1.0625rem;color:var(--soft)}
.pass[hidden],.pass [hidden]{display:none}
.pass div{display:flex;flex-wrap:wrap;gap:0 1.5rem}
.pass button,.pass a{min-height:44px;padding:.5rem 0;border:0;background:none;color:var(--accent);font:inherit;line-height:28px;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
.pass input{width:100%;margin:.5rem 0;padding:.6rem;border:1px solid var(--accent);background:none;color:var(--ink);font:inherit;font-size:1rem}
footer{margin-top:3rem;padding-top:1.5rem;border-top:1px solid var(--accent);color:var(--soft);font-size:1rem}
footer img{display:block;width:auto;height:44px;margin:0 0 .9rem -3px;mix-blend-mode:darken;mask-image:linear-gradient(90deg,transparent,#000 2%,#000 98%,transparent),linear-gradient(transparent,#000 4%,#000 96%,transparent);mask-composite:intersect}
footer .about{font:italic 400 1.375rem/1.35 'Cormorant Garamond',Georgia,serif;color:var(--ink)}
footer .more{display:flex;flex-wrap:wrap;gap:0 1.5rem;margin:.4rem 0 1rem}
footer .more a{padding:.5rem 0}
footer small{display:block;font-size:.9375rem}
@media(min-width:900px){
.card{display:grid;grid-template-columns:minmax(0,46fr) minmax(0,54fr)}
.art{position:sticky;top:0;height:100vh;max-height:none;aspect-ratio:auto}
.art::after{inset:22px}
.inside{padding:5rem 3.5rem 4rem;margin:0 auto;width:100%}
}
@media(min-width:600px) and (max-width:899px){.photo .inside{padding:3.5rem 3.5rem 3rem;max-width:42rem;margin-top:-7rem}}
@media(min-width:900px){
.photo.card{grid-template-columns:minmax(0,56fr) minmax(0,44fr)}
.photo .art{height:100vh;max-height:none;aspect-ratio:auto}
.photo .inside{max-width:40rem;width:100%;margin:0 auto;padding:6rem 3.5rem 4rem}
}
@media print{.listen,.pass,.more{display:none}.art{position:relative;height:auto}}
`

/** Lyrics exactly as approved. A `[Section]` line becomes that section's small heading. */
function lyricSections(lyrics) {
  const sections = [{ label: '', lines: [] }]
  for (const line of lyrics.replace(/\r\n?/g, '\n').split('\n')) {
    const tag = /^\s*\[([^\]]+)\]\s*$/.exec(line)
    if (tag) sections.push({ label: tag[1], lines: [] })
    else sections.at(-1).lines.push(line)
  }
  return sections.map(({ label, lines }) => {
    const text = lines.join('\n').trim()
    if (!label && !text) return ''
    return `<div class="verse">${label ? `<h3>${escape(label)}</h3>` : ''}${text ? `<p>${escape(text)}</p>` : ''}</div>`
  }).join('')
}

// Checked again here, so stored data alone can never point a card anywhere else.
const PLAYER = /^https:\/\/suno\.com\/embed\/[0-9a-f-]{36}$/
const SONG_LINK = /^https:\/\/suno\.com\/[\w/-]+$/

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Sonari's own player. The browser supplies pause, seek and volume, and works without the script. */
const hostedPlayer = ({ audio }, urls, link) => `<div class="player">
<button type="button" id="play" hidden>Play Your Song</button>
<audio id="song" controls controlslist="nodownload" preload="metadata" src="${escape(urls.audio)}"></audio>
<p class="get"><a href="${escape(urls.download)}">Download Your Song</a> <span>MP3, ${clock(audio.seconds)}</span></p>
<p id="trouble" role="status" hidden>The song couldn't be loaded. Reload this page to try again${link ? `, or ${link}listen on Suno</a>` : ''}.</p>
</div>`

/**
 * @param {{art: string, audio: string, download: string}} urls where this viewer loads each from
 * @param {boolean} [shared] whether it is open through its private link, which can be passed on
 */
export function cardPage(view, urls, shared = false) {
  const { title, lyrics, recipientName, takeUrl, player, greeting, design } = view
  const art = design.art
    ? `<img src="${escape(urls.art)}" alt="${escape(design.artDescription || 'Picture made for this card')}" width="1024" height="1536">`
    : drawScene(design.scene, design.palette)
  const paragraphs = greeting.message.split(/\n{2,}/).filter(Boolean).map((text) => `<p>${escape(text)}</p>`).join('')
  const hasGreeting = greeting.heading || paragraphs || greeting.signature
  const link = SONG_LINK.test(takeUrl) ? `<a href="${escape(takeUrl)}" target="_blank" rel="noopener noreferrer">` : null
  const hosted = isHosted(view)
  const listen = hosted ? hostedPlayer(view, urls, link) : PLAYER.test(player ?? '')
    ? `<iframe src="${player}" title="Suno player: ${escape(title)}" allow="encrypted-media" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>${link ? `<p>This player is provided by Suno. If it doesn't start, ${link}listen on Suno</a>.</p>` : ''}`
    : link ? `<p>${link}Listen to the song on Suno</a></p>` : ''

  return shell('A song for you | Sonari Music Group', PALETTES[design.palette], `
<main class="card ${design.lettering === 'script' ? 'script' : 'classic'}${design.art && design.photo ? ' photo' : ''}">
<div class="art">${art}</div>
<div class="inside">
<h1>${escape(title)}</h1>
<p class="for">An original song for ${escape(recipientName)}</p>
${hasGreeting ? `<section class="greeting">${greeting.heading ? `<h2>${escape(greeting.heading)}</h2>` : ''}${paragraphs}${greeting.signature ? `<p class="sign">${escape(greeting.signature)}</p>` : ''}</section>` : ''}
${listen ? `<section class="listen"><h2>Listen</h2>${listen}<p>${hosted ? 'You need an internet connection to play the song here. To listen offline, download it first.' : 'You need an internet connection to play the song.'}</p></section>` : ''}
<section class="words"><h2>The words</h2>${lyricSections(lyrics)}</section>
${shared ? `<section class="pass" id="pass" aria-label="Share this card" hidden>
<p>Share this card with anyone you like. Whoever has its link can open it.</p>
<div><button type="button" id="share" hidden>Share</button><button type="button" id="copy">Copy link</button><a id="mail">Email</a><a id="sms">Text message</a></div>
<input id="address" readonly aria-label="Link to this card" hidden>
<p id="passed" role="status"></p>
</section>` : ''}
<footer><img src="/brand/sonari-wordmark.webp" alt="Sonari" width="700" height="231"><p class="about">A Sonari is a song written for one person.</p>
<p class="more"><a href="/#what-is-a-sonari" target="_blank" rel="noopener noreferrer">What is a Sonari?</a><a href="/commission" target="_blank" rel="noopener noreferrer">Create a Sonari</a></p>
<small>Sonari Music Group. A New Genre of Music.</small></footer>
</div>
</main>${scriptsOf(view, shared).map((script) => `<script>${script}</script>`).join('')}`, STYLE, view, shared)
}

/** The same answer for a link that never existed, was mistyped or was turned off. */
export const missingPage = () => shell('Card not available | Sonari Music Group', PALETTES.linen, `
<main class="gone"><h1>This card isn't available</h1><p>The link may be incomplete, or it may have been turned off. Please ask the person who sent it.</p><p>Sonari Music Group</p></main>`,
`.gone{max-width:34rem;margin:0 auto;padding:22vh 1.5rem 3rem}
h1{font:500 2.6rem/1.1 'Cormorant Garamond',Georgia,serif;margin-bottom:1rem}
.gone p+p{margin-top:2rem;color:var(--soft)}`)
