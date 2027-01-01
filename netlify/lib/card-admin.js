/** The dashboard's Song Card designer: its styles, markup and script, placed into admin.js. */

export const CARD_CSS = String.raw`
    #card { display: none; margin: 24px 0 0; }
    #card h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: #fff; }
    #card h4 { color: #fff; font-size: 1rem; margin-bottom: 10px; }
    #card [hidden] { display: none; }
    #card .form-group { margin-bottom: 18px; }
    #card .form-row { gap: 14px; }
    #card #greetingText { font-family: inherit; min-height: 190px; line-height: 1.55; }
    #card .hint { font-size: 0.85rem; color: #aaa; margin-top: 6px; }
    #card .note { margin: 14px 0; padding: 12px 14px; border-radius: 4px; background: #242424; color: #ddd; }
    #card .note.bad { background: #3a1a1a; color: #ff9c9c; }
    #card .note.act { background: #3a3010; color: #ffd966; }
    #card a { color: #d4af37; }
    .card-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 390px); gap: 28px; margin-top: 18px; }
    .card-part { padding-top: 18px; margin-top: 18px; border-top: 1px solid #333; }
    .art-choices { display: flex; flex-wrap: wrap; gap: 10px; border: 0; }
    #card .art-choices label { position: relative; width: 84px; margin: 0; cursor: pointer; font-weight: normal; font-size: 0.8rem; text-align: center; }
    .art-choices input { position: absolute; opacity: 0; width: 84px; height: 105px; margin: 0; cursor: pointer; }
    .art-choices .thumb { display: grid; place-items: center; width: 84px; height: 105px; margin-bottom: 4px; object-fit: cover; border: 2px solid #444; border-radius: 4px; background: #111; color: #ddd; padding: 4px; }
    .art-choices img.thumb { padding: 0; }
    .art-choices input:checked + .thumb { border-color: #d4af37; }
    .art-choices input:focus-visible + .thumb { outline: 2px solid #d4af37; outline-offset: 2px; }
    .preview-side { position: sticky; top: 12px; align-self: start; min-width: 0; }
    .preview-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 10px; }
    .preview-bar .btn[aria-pressed="true"] { background: #d4af37; color: #000; }
    #previewBox { position: relative; height: 700px; overflow: hidden; border: 1px solid #444; border-radius: 8px; background: #111; }
    #previewBox iframe { display: block; width: 100%; height: 100%; border: 0; transform-origin: 0 0; }
    .card-grid.wide { grid-template-columns: minmax(0, 1fr); }
    .card-grid.wide .preview-side { position: static; order: -1; }
    .card-grid.wide #previewBox { height: 560px; }
    #cardLink { font-family: monospace; }
    .check { display: flex; gap: 10px; align-items: flex-start; margin: 10px 0; font-weight: normal; color: #ddd; }
    .check input { width: 20px; height: 20px; flex: none; padding: 0; accent-color: #d4af37; }
    #mp3Progress { width: 100%; height: 10px; margin-top: 12px; accent-color: #d4af37; }
    .mp3 { margin-top: 12px; padding: 12px; border: 1px solid #444; border-radius: 4px; }
    .mp3.used { border-color: #d4af37; }
    .mp3 audio { display: block; width: 100%; height: 44px; margin: 10px 0; }
    @media (max-width: 900px) {
      .card-grid { grid-template-columns: minmax(0, 1fr); gap: 20px; }
      .preview-side { position: static; }
      #card .btn { flex: 1 1 auto; }
    }
`

export const CARD_HTML = String.raw`
      <div id="card" class="info-box">
        <h3>Song Card <span class="state" id="cardState" hidden></span> <span class="state good" id="mp3State" hidden>Hosted MP3</span></h3>
        <p id="cardMessage" class="note" role="status" hidden></p>

        <div id="cardStart" hidden>
          <p style="margin: 10px 0 16px;">Make a digital greeting card for this song. ChatGPT writes a short greeting, then OpenAI makes an original photorealistic cover photo from a detail in the song or story. You review and change everything. The card stays private. Nothing is sent to the customer.</p>
          <div class="actions">
            <button class="btn btn-primary" id="cardCreate" onclick="createCard(true)">CREATE PHOTO CARD</button>
            <button class="btn btn-quiet" id="cardManual" onclick="createCard(false)">Start without ChatGPT</button>
          </div>
          <p class="hint">CREATE PHOTO CARD makes two paid requests, about 6 cents in all at OpenAI's list prices, charged to your Netlify credits. It asks you first. The photo can take a few minutes.</p>
        </div>

        <div id="cardEditor" hidden>
          <div id="cardStale" class="note act" hidden>
            <p id="cardStaleText" style="margin-bottom: 10px;"></p>
            <button class="btn btn-small btn-primary" onclick="refreshCard()">UPDATE CARD FROM ORDER</button>
          </div>
          <div class="card-grid" id="cardGrid">
            <div>
              <h4 id="artLabel">Cover photo</h4>
              <p id="photoState" class="note" role="status" style="margin-top: 0;"></p>
              <button class="btn btn-primary" id="cardPhoto" onclick="photoFromSong()">CREATE PHOTO FROM THIS SONG</button>
              <p class="hint" id="cardPhotoHint"></p>
              <fieldset class="art-choices" id="artChoices" aria-labelledby="artLabel" style="margin-top: 16px;"></fieldset>
              <p class="hint">Photos are made by OpenAI. They are photorealistic, but not pictures of a real place, object or moment. Earlier pictures are always kept.</p>
              <details id="photoOwn" style="margin: 14px 0;">
                <summary style="cursor: pointer; color: #fff;">Describe the photo yourself</summary>
                <div class="form-group" style="margin-top: 14px;">
                  <label for="artDirection">What it should show</label>
                  <textarea id="artDirection" maxlength="600" style="font-family: inherit;" aria-describedby="photoReason"></textarea>
                  <p class="hint" id="photoReason"></p>
                  <p class="hint">Only this description, the occasion's photo style and the page colors are sent. Leave out names and private details.</p>
                </div>
                <button class="btn btn-small btn-quiet" id="cardPaint" onclick="photoFromText()">MAKE PHOTO FROM THIS DESCRIPTION</button>
                <p class="hint">One paid request, about 4 cents.</p>
              </details>
              <div class="form-group">
                <label for="artDescription">Photo description for screen readers</label>
                <input type="text" id="artDescription" maxlength="200" autocomplete="off">
                <p class="hint">Check this matches the photo you choose.</p>
              </div>
              <p class="hint" id="cardPaintNote"></p>

              <div class="card-part">
              <h4>Greeting</h4>
              <div class="form-group">
                <label for="greetingHeading">Greeting heading</label>
                <input type="text" id="greetingHeading" maxlength="80" autocomplete="off">
              </div>
              <div class="form-group">
                <label for="greetingText">Greeting</label>
                <textarea id="greetingText" maxlength="900" aria-describedby="greetingHint"></textarea>
                <p class="hint" id="greetingHint">Check every fact before you approve. ChatGPT can get details wrong.</p>
              </div>
              <div class="form-group">
                <label for="greetingSignature">From</label>
                <input type="text" id="greetingSignature" maxlength="160" autocomplete="off" aria-describedby="fromHint">
                <p class="hint" id="fromHint">One line for everyone giving this card, such as "With love, Anna, Ben and Chris". It appears only on the card. The customer's name and email on the order do not change.</p>
              </div>
              <div class="actions">
                <button class="btn btn-small btn-quiet" id="cardWrite" onclick="writeCard()">Ask ChatGPT for a new greeting</button>
                <button class="btn btn-small btn-quiet" id="cardSuggestion" onclick="useSuggestion()" hidden>Show ChatGPT's last suggestion</button>
              </div>
              <p class="hint" id="cardWriteNote"></p>
              </div>

              <div class="card-part">
                <h4>Look</h4>
                <div class="form-row">
                  <div class="form-group"><label for="cardPalette">Colors</label><select id="cardPalette"></select></div>
                  <div class="form-group"><label for="cardLettering">Lettering</label><select id="cardLettering"></select></div>
                </div>
                <div class="form-group">
                  <label for="cardScene">Built-in illustration</label>
                  <select id="cardScene"></select>
                  <p class="hint">A drawing, not a photo. Only used when no photo is chosen.</p>
                </div>
              </div>

              <div class="card-part">
                <h4 id="mp3Label">Song audio</h4>
                <p id="mp3Now" class="note" style="margin-top: 0;"></p>
                <p id="mp3Setup" class="note act" hidden></p>
                <div id="mp3List"></div>
                <button class="btn btn-small btn-quiet" id="mp3Suno" onclick="useMp3(null)" style="margin-top: 12px;" hidden>Use Suno's player instead</button>
                <details id="mp3New" style="margin: 14px 0;">
                  <summary style="cursor: pointer; color: #fff;">Upload MP3</summary>
                  <div class="form-group" style="margin: 14px 0 0;">
                    <label for="mp3File" id="mp3FileLabel">MP3 file of the selected version</label>
                    <input type="file" id="mp3File" accept="audio/mpeg,.mp3">
                  </div>
                  <label class="check"><input type="checkbox" id="mp3Right"><span id="mp3RightText"></span></label>
                  <label class="check"><input type="checkbox" id="mp3Rights"><span>Sonari is allowed to host this recording and let the recipient download it.</span></label>
                  <button class="btn btn-small btn-primary" id="mp3Upload" onclick="uploadMp3()">UPLOAD MP3</button>
                  <progress id="mp3Progress" max="100" value="0" aria-label="Upload progress" hidden></progress>
                  <p class="hint">MP3 only, up to 30 MB. The file goes to private storage. The card does not use it until you listen and accept it, and only in Hosted Audio Mode.</p>
                </details>
                <button class="btn btn-small btn-quiet" disabled>Import selected MP3 from Suno</button>
                <p class="hint">Not available. Suno has not published what a download costs or how it sends the file, so this has not been turned on. Nothing here can spend a download credit.</p>
              </div>

              <div class="card-part">
                <div class="actions">
                  <button class="btn btn-primary" id="cardSave" onclick="saveCard()">SAVE DRAFT</button>
                  <button class="btn btn-quiet" id="cardDiscard" onclick="discardCard()">Discard changes</button>
                  <button class="btn" id="cardApprove" onclick="approveCard()">APPROVE CARD</button>
                </div>
                <p class="hint" id="cardSaved"></p>
              </div>

              <div class="card-part" id="cardShare" hidden>
                <h4>Private link</h4>
                <p id="cardShareText" style="margin-bottom: 12px;"></p>
                <div class="form-group" id="cardLinkBox" hidden>
                  <label for="cardLink">Copy this link now. It is shown only once.</label>
                  <input type="text" id="cardLink" readonly onfocus="this.select()">
                  <div class="actions" style="margin-top: 10px;">
                    <button class="btn btn-small btn-primary" onclick="copyLink()">COPY LINK</button>
                    <button class="btn btn-small btn-quiet" id="cardLinkShare" onclick="shareLink()" hidden>Share</button>
                    <a class="btn btn-small btn-quiet" id="cardLinkMail">Email</a>
                    <a class="btn btn-small btn-quiet" id="cardLinkText">Text message</a>
                  </div>
                  <p class="hint">Email and Text message open a draft in your own app. Nothing is sent until you send it there.</p>
                </div>
                <div class="actions">
                  <button class="btn btn-small btn-quiet" id="cardLinkMake" onclick="shareCard()"></button>
                  <button class="btn btn-small btn-quiet" id="cardLinkOff" onclick="revokeCard()">Turn link off</button>
                </div>
              </div>
            </div>

            <div class="preview-side">
              <div class="preview-bar" role="group" aria-label="Preview size">
                <button class="btn btn-small btn-quiet" id="previewPhone" aria-pressed="true" onclick="previewSize(false)">Phone</button>
                <button class="btn btn-small btn-quiet" id="previewWide" aria-pressed="false" onclick="previewSize(true)">Computer</button>
                <a id="previewOpen" target="_blank" rel="noopener">Open saved card</a>
              </div>
              <p id="previewBadge" class="note act" style="margin: 0 0 10px; padding: 7px 12px;">No photo chosen. This is the built-in illustration.</p>
              <div id="previewBox"><iframe id="cardPreview" title="Song Card preview"></iframe></div>
              <p class="hint" id="previewNote" role="status"></p>
            </div>
          </div>
        </div>
      </div>
`

/** The site-wide choice of player, beside the Suno account. */
export const MODE_HTML = String.raw`
    <div class="info-box" id="audioMode">
      <strong>Song Card audio</strong>
      <p id="modeNow" role="status" style="margin-top: 8px;">Checking...</p>
      <p id="modeWhere" style="margin-top: 8px;"></p>
      <p id="modeStorage" style="margin-top: 8px;"></p>
      <div style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 16px;">
        <button class="btn" id="modeCheck" onclick="checkStorage()" hidden>Check storage</button>
        <button class="btn" id="modeTesting" onclick="setMode('testing')" hidden>Go back to Testing Mode</button>
      </div>
      <details id="modeHosted" style="margin-top: 16px;" hidden>
        <summary style="cursor: pointer;">Switch to Hosted Audio Mode</summary>
        <p style="margin: 12px 0;">Cards approved after this play the MP3 you accepted, from private storage, and let the recipient download it. A card without an accepted MP3 still uses Suno's player. Cards you already approved, and their links, stay as they are until you approve them again.</p>
        <label for="modeConfirm">Type HOSTED to confirm</label>
        <input type="text" id="modeConfirm" autocomplete="off" style="max-width: 220px; margin: 6px 0 12px;">
        <button class="btn" id="modeOn" onclick="setMode('hosted')" style="display: block;">TURN ON HOSTED AUDIO</button>
      </details>
    </div>
`

export const CARD_JS = String.raw`
    // --- Song Card designer ---
    let card = null;
    let cardOptions = null;
    let cardKey = null;
    let cardBusy = false;
    let cardForm = '';
    let previewTimer = null;
    let previewCount = 0;
    let artTimer = null;
    let artPending = false;
    let mp3Storage = { ready: false };
    let mp3Sending = false;
    let mp3Shown = '';
    const byId = (id) => document.getElementById(id);
    const GREETING_FIELDS = { heading: 'greetingHeading', message: 'greetingText', signature: 'greetingSignature' };
    const DESIGN_FIELDS = { scene: 'cardScene', palette: 'cardPalette', lettering: 'cardLettering', artDirection: 'artDirection', artDescription: 'artDescription' };

    const readFields = (fields) => Object.fromEntries(Object.entries(fields).map(([name, id]) => [name, byId(id).value]));
    const chosenArt = () => document.querySelector('#artChoices input:checked')?.value || null;
    const cardEdits = () => ({ greeting: readFields(GREETING_FIELDS), design: { ...readFields(DESIGN_FIELDS), art: chosenArt() } });
    // Pictures made before photos became the default are paintings
    const isPhoto = (art) => Boolean(art) && art.kind === 'photo';
    const artShown = () => card.arts.find((art) => art.id === chosenArt());
    // An idea already paid for that has not become a photo yet
    const readyIdea = () => {
      const idea = card.photoIdea;
      return idea && !card.arts.some((art) => art.createdAt > idea.createdAt) ? idea : null;
    };
    const cardUnsaved = () => Boolean(card) && JSON.stringify(cardEdits()) !== cardForm;

    function cardMessage(text, tone) {
      const el = byId('cardMessage');
      el.hidden = !text;
      el.textContent = text || '';
      el.className = 'note' + (tone ? ' ' + tone : '');
    }

    function clearCard() {
      cardKey = card = null;
      cardForm = '';
      artPending = false;
      clearTimeout(previewTimer);
      clearTimeout(artTimer);
      previewCount++;
      byId('cardPreview').removeAttribute('srcdoc');
      mp3Shown = '';
      byId('mp3List').replaceChildren();
      byId('mp3State').hidden = true;
      byId('mp3File').value = '';
      byId('mp3Right').checked = byId('mp3Rights').checked = false;
      forgetLink();
      byId('card').style.display = 'none';
      cardMessage('');
    }

    // Shown once a finished version is saved. A changed selection reads the card again.
    function showCard(order) {
      if (order.songStatus !== 'complete' || !savedTake) return clearCard();
      const key = loadedOrder + ' ' + savedTake.id;
      if (key === cardKey) return;
      const typed = cardKey && cardKey.startsWith(loadedOrder) && cardUnsaved() ? cardEdits() : null;
      if (!typed) clearCard();
      cardKey = key;
      loadCard(typed);
    }

    async function cardRequest(action, more) {
      const order = loadedOrder;
      const res = await fetch('/api/card' + (action ? '' : '?orderNumber=' + encodeURIComponent(order)), action && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber: order, action, ...more })
      });
      const data = await res.json().catch(() => ({}));
      return { ...data, ok: res.ok, error: res.ok ? data.error : data.error || 'No clear answer from the server (HTTP ' + res.status + '). Load the order again to see what is stored.' };
    }

    // Runs one request with the buttons off. Returns null if another order is open by then.
    async function cardAction(message, action, more) {
      if (cardBusy) return null;
      const request = loadRequest;
      cardBusy = true;
      cardButtons();
      cardMessage(message);
      let data;
      try {
        data = await cardRequest(action, more);
      } catch (err) {
        data = { ok: false, error: 'The answer was lost, so this may or may not have happened. Load the order again to see what is stored.' };
      }
      cardBusy = false;
      showOrders(orderPage, true);
      if (request !== loadRequest) { cardButtons(); return null; }
      if (!data.ok) cardMessage(data.error, 'bad');
      cardButtons();
      return data;
    }

    async function loadCard(typed) {
      const key = cardKey;
      byId('card').style.display = 'block';
      if (!typed) byId('cardStart').hidden = byId('cardEditor').hidden = byId('cardState').hidden = true;
      cardMessage('Loading the Song Card...');
      let data;
      try {
        data = await cardRequest();
      } catch (err) {
        data = { ok: false, error: 'The Song Card could not be loaded. Load the order again to retry.' };
      }
      if (key !== cardKey) return;
      if (!data.ok) return cardMessage(data.error, 'bad');
      cardOptions = data.options;
      mp3Storage = data.storage;
      cardMessage('');
      acceptCard(data.card, typed);
    }

    // Take the server's card. Edits given as keep stay in the form as unsaved changes.
    function acceptCard(next, keep) {
      card = next;
      byId('card').style.display = 'block';
      byId('cardStart').hidden = Boolean(card);
      byId('cardEditor').hidden = !card;
      byId('cardState').hidden = !card;
      if (!card) return;
      for (const [id, options] of [['cardScene', cardOptions.scenes], ['cardPalette', cardOptions.palettes], ['cardLettering', cardOptions.letterings]]) {
        if (!byId(id).options.length) byId(id).append(...options.map((item) => new Option(item.label, item.id)));
      }
      showArt();
      showMp3();
      fillCard(card);
      cardForm = JSON.stringify(cardEdits());
      if (keep) fillCard(keep);
      cardStatus();
      previewCard();
      watchArt();
    }

    function fillCard(from) {
      for (const [name, id] of Object.entries(GREETING_FIELDS)) byId(id).value = from.greeting[name];
      for (const [name, id] of Object.entries(DESIGN_FIELDS)) byId(id).value = from.design[name];
      pickArt(from.design.art);
    }

    function pickArt(id) {
      for (const input of document.querySelectorAll('#artChoices input')) input.checked = input.value === (id || '');
    }

    function showArt() {
      const choice = (value, thumb, text) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'art';
        input.value = value;
        input.addEventListener('change', () => {
          const art = card.arts.find((item) => item.id === value);
          if (art && art.description) byId('artDescription').value = art.description;
          cardChanged();
        });
        label.append(input, thumb, text);
        return label;
      };
      let photos = 0;
      let others = 0;
      byId('artChoices').replaceChildren(
        ...card.arts.map((art) => {
          const image = document.createElement('img');
          image.className = 'thumb';
          image.alt = '';
          image.src = '/api/card-art?orderNumber=' + encodeURIComponent(card.orderNumber) + '&id=' + encodeURIComponent(art.id);
          return choice(art.id, image, isPhoto(art) ? 'Photo ' + ++photos : 'Painting ' + ++others);
        }),
        choice('', element('span', 'thumb', 'Drawing'), 'Built-in illustration'));
    }

    const PARTS = { version: 'the selected version', title: 'the song title', lyrics: 'the lyrics' };
    const centralTime = (time) => new Date(time).toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short' }) + ' Central';

    const MODE_NAMES = { testing: 'Testing Mode', hosted: 'Hosted Audio Mode' };
    const PLAYS = { hosted: 'the hosted MP3', suno: 'Suno\'s player' };
    // An approved card keeps its player until it is approved again
    const playerChanged = () => card.status === 'approved' && card.delivery !== card.nextDelivery;

    function cardStatus() {
      const stale = card.stale.length > 0;
      const [label, tone] = STATE_LABELS[stale ? 'card-review' : 'card-' + card.status];
      byId('cardState').textContent = label;
      byId('cardState').className = 'state ' + tone;
      byId('cardStale').hidden = !stale;
      byId('cardStaleText').textContent = stale ? 'The order changed after this card was made: ' + card.stale.map((part) => PARTS[part]).join(', ') + '. The preview still shows the earlier one. Update the card, then review and approve it again.' : '';
      byId('previewOpen').href = '/api/card-preview?orderNumber=' + encodeURIComponent(card.orderNumber);
      byId('cardShare').hidden = card.status !== 'approved' && !card.share;
      byId('cardShareText').textContent = !card.share ? 'Off. Nobody outside this dashboard can open this card. Making a link does not send it to anyone.'
        : 'On since ' + centralTime(card.share.createdAt) + '. Anyone with the link can open the card.' +
          (card.share.hosted ? ' It plays and offers the hosted MP3.' : ' It uses Suno\'s player.') +
          (card.share.revision !== card.revision ? ' It still shows the version you approved earlier. Approve your changes and make a new link to replace it.' : '');
      byId('cardLinkMake').textContent = card.share ? 'Replace link' : 'MAKE PRIVATE LINK';
      cardButtons();
    }

    function cardButtons() {
      byId('cardCreate').disabled = byId('cardManual').disabled = cardBusy;
      if (!card) return;
      const unsaved = cardUnsaved();
      const stale = card.stale.length > 0;
      const painting = artPending || (card.jobs.art && card.jobs.art.status === 'running');
      const writing = card.jobs.text && card.jobs.text.status === 'running';
      byId('cardSave').disabled = byId('cardDiscard').disabled = cardBusy || !unsaved;
      byId('cardApprove').disabled = cardBusy || unsaved || stale || (card.status === 'approved' && !playerChanged()) || !card.greeting.message;
      byId('cardApprove').textContent = playerChanged() ? 'APPROVE AGAIN WITH ' + PLAYS[card.nextDelivery].toUpperCase() : 'APPROVE CARD';
      byId('cardWrite').disabled = cardBusy || stale || writing;
      byId('cardPaint').disabled = cardBusy || stale || painting;
      byId('cardPhoto').disabled = cardBusy || stale || painting || (writing && !readyIdea());
      byId('cardPhoto').textContent = painting ? 'Making the photo...' : card.arts.some(isPhoto) ? 'CREATE ANOTHER PHOTO FROM THIS SONG' : 'CREATE PHOTO FROM THIS SONG';
      byId('cardPhotoHint').textContent = readyIdea() ? 'ChatGPT has already chosen a scene. One paid request, about 4 cents at OpenAI\'s list price. It asks you first.'
        : 'ChatGPT chooses a scene from the lyrics and story, then OpenAI makes the photo. Two paid requests, about 6 cents in all. It asks you first.';
      const shown = artShown();
      byId('photoState').textContent = (painting ? 'Your new photo is being made. This can take a few minutes. ' : '') +
        (isPhoto(shown) ? 'This card shows a photorealistic picture made by OpenAI.' : shown ? 'This card shows a painted picture made by OpenAI, not a photo.'
          : 'This card has no photo yet. It shows the built-in illustration.');
      byId('previewBadge').hidden = isPhoto(shown);
      byId('previewBadge').textContent = shown ? 'No photo chosen. This is a painted picture.' : 'No photo chosen. This is the built-in illustration.';
      const idea = card.photoIdea;
      byId('photoReason').textContent = idea && idea.artDirection === byId('artDirection').value.trim() ? 'Why ChatGPT chose this: ' + idea.artReason : '';
      byId('cardLinkMake').disabled = cardBusy || unsaved || stale || card.status !== 'approved';
      byId('cardLinkOff').hidden = !card.share;
      byId('cardLinkOff').disabled = cardBusy;
      const last = card.suggestion;
      const typed = readFields(GREETING_FIELDS);
      byId('cardSuggestion').hidden = !last || (last.greeting.heading === typed.heading && last.greeting.message === typed.message);
      byId('cardSuggestion').disabled = cardBusy;
      for (const [id, job] of [['cardWriteNote', card.jobs.text], ['cardPaintNote', card.jobs.art]]) {
        byId(id).textContent = job && job.status === 'failed' ? 'Last request: ' + job.error : '';
      }
      mp3Buttons();
      byId('cardSaved').textContent = unsaved ? 'You have unsaved changes.' + (card.status === 'approved' ? ' Saving them turns this card back into a draft.' : '')
        : card.status === 'approved' ? '✓ Approved ' + centralTime(card.approvedAt) + '. Nothing was sent.'
        : '✓ Saved ' + centralTime(card.updatedAt) + '.' + (card.greeting.message ? '' : ' Write a greeting to approve this card.');
      byId('previewNote').textContent = unsaved ? 'Showing your unsaved changes.' : 'Showing the saved card as a recipient would see it. A shared card also has small buttons to copy or share its link.';
    }

    function cardChanged() {
      cardButtons();
      clearTimeout(previewTimer);
      previewTimer = setTimeout(previewCard, 700);
    }

    async function previewCard() {
      const count = ++previewCount;
      let data;
      try {
        data = await cardRequest('preview', cardEdits());
      } catch (err) {
        data = { ok: false, error: 'The preview could not be updated.' };
      }
      if (count !== previewCount || !card) return;
      if (!data.ok) { byId('previewNote').textContent = data.error; return; }
      const frame = byId('cardPreview');
      const top = frame.contentWindow ? frame.contentWindow.scrollY : 0;
      frame.onload = () => frame.contentWindow.scrollTo(0, top);
      frame.srcdoc = data.html;
    }

    // The computer view is a full-size page, scaled down to fit
    function previewSize(wide) {
      byId('previewPhone').setAttribute('aria-pressed', String(!wide));
      byId('previewWide').setAttribute('aria-pressed', String(wide));
      byId('cardGrid').classList.toggle('wide', wide);
      const box = byId('previewBox');
      const scale = wide ? Math.min(1, box.clientWidth / 1200) : 1;
      const style = byId('cardPreview').style;
      style.width = wide ? '1200px' : '';
      style.height = wide ? box.clientHeight / scale + 'px' : '';
      style.transform = wide ? 'scale(' + scale + ')' : '';
    }

    const lastJob = (kind) => card.jobs[kind] ? card.jobs[kind].at : null;

    const SENT = 'Sent to OpenAI: the names of the recipient and giver, their relationship, the occasion, the giver\'s story answers, and the song\'s title and lyrics. Email addresses, order numbers and links are not sent.';
    const PHOTO_COST = 'about 4 cents';

    async function createCard(withAI) {
      if (withAI && !confirm('Create the photo card with ChatGPT?\n\nThis makes two paid requests, one after the other:\n1. The greeting, look and photo idea, about 2 cents\n2. One cover photo, ' + PHOTO_COST + '\n\nThese are estimates from OpenAI\'s list prices, charged to your Netlify credits. If the first fails, the second is not requested.\n\n' + SENT)) return;
      const data = await cardAction('Creating the card...', 'create');
      if (!data || !data.ok) return;
      acceptCard(data.card);
      // Someone else may have made it meanwhile
      const fresh = data.card.revision === 1 && !data.card.greeting.message && !data.card.suggestion;
      if (!withAI || !fresh) return cardMessage(withAI ? 'This order already had a card, so nothing was requested.' : 'Card started. Write a greeting, then save.');
      if (await askForGreeting()) await startPhoto();
    }

    // One confirmed click: an idea from the song if there isn't one waiting, then the photo
    async function photoFromSong() {
      const idea = readyIdea();
      if (!confirm('Create a new cover photo from this song?\n\n' +
        (idea ? 'ChatGPT has already chosen the scene, so this makes one paid request, ' + PHOTO_COST + '.\n\nScene: ' + idea.artDirection
          : 'This makes two paid requests, one after the other:\n1. ChatGPT chooses a scene from the lyrics and story, about 2 cents\n2. One photo, ' + PHOTO_COST + '\nIf the first fails, the second is not requested.\n\n' + SENT) +
        '\n\nThese are estimates from OpenAI\'s list prices, charged to your Netlify credits. Your saved card and earlier pictures stay as they are until you press SAVE DRAFT.')) return;
      if (!idea) {
        const data = await cardAction('ChatGPT is choosing a scene from the song...', 'idea', { last: lastJob('text') });
        if (!data || !data.card) return;
        acceptCard(data.card, cardUnsaved() ? cardEdits() : null);
        if (data.error) return cardMessage(data.error, 'bad');
      }
      byId('artDirection').value = card.photoIdea.artDirection;
      await startPhoto(card.photoIdea.artDescription);
    }

    async function photoFromText() {
      if (!byId('artDirection').value.trim()) return cardMessage('Describe the photo you want first.', 'bad');
      if (!confirm('Make one new photo from your description?\n\nThis is one paid request, ' + PHOTO_COST + ' at OpenAI\'s list price, charged to your Netlify credits. Your saved card and earlier pictures stay as they are until you press SAVE DRAFT.')) return;
      await startPhoto();
    }

    function writeCard() {
      if (confirm('Ask ChatGPT for a new greeting and look? No photo is made.\n\nThis makes one paid request, about 2 cents at OpenAI\'s list price.' +
        (card.greeting.message || cardUnsaved() ? '\n\nThe new suggestion replaces what is in the form, including unsaved changes. Your saved card stays until you press SAVE DRAFT.' : ''))) askForGreeting();
    }

    async function askForGreeting() {
      const data = await cardAction('ChatGPT is writing. This usually takes under a minute...', 'write', { last: lastJob('text') });
      if (!data || !data.card) return false;
      const failed = !data.ok || data.error;
      acceptCard(data.card, failed ? cardEdits() : null);
      if (failed) { cardMessage(data.error, 'bad'); return false; }
      if (JSON.stringify(data.card.greeting) !== JSON.stringify(data.card.suggestion.greeting)) useSuggestion();
      else cardMessage('✓ Greeting saved as a draft. Read it carefully and change anything you like.');
      return true;
    }

    // Puts ChatGPT's last answer in the form. Nothing is saved until SAVE DRAFT.
    function useSuggestion() {
      // The order names only the customer, so a From line someone typed is kept
      const from = byId('greetingSignature').value;
      fillCard({ greeting: { ...card.suggestion.greeting, ...(from.trim() && { signature: from }) }, design: { ...card.suggestion.design, art: chosenArt() } });
      if (chosenArt()) {
        const art = card.arts.find((item) => item.id === chosenArt());
        if (art && art.description) byId('artDescription').value = art.description;
      }
      cardMessage('Showing ChatGPT\'s suggestion. It is not saved yet. Press SAVE DRAFT to keep it, or Discard changes to go back.');
      cardButtons();
      previewCard();
    }

    async function saveCard() {
      const edits = cardEdits();
      const data = await cardAction('Saving...', 'save', { revision: card.revision, ...edits });
      if (!data || !data.ok) return;
      // Keep anything typed while it was saving
      const typed = JSON.stringify(cardEdits()) === JSON.stringify(edits) ? null : cardEdits();
      acceptCard(data.card, typed);
      cardMessage('✓ Draft saved.');
    }

    function discardCard() {
      if (!confirm('Discard your unsaved changes and go back to the saved card?')) return;
      fillCard(card);
      cardMessage('');
      cardButtons();
      previewCard();
    }

    async function approveCard() {
      if (!confirm('Approve this card?\n\nThis records that you checked the greeting, the names, the lyrics and the song. ' + (card.nextDelivery === 'hosted' ? 'Recipients could play and download the hosted MP3.' : 'The song plays in Suno\'s player' + (mp3Storage.mode === 'testing' ? ', because this site is in Testing Mode.' : '.')) + ' It does not send or share anything.' +
        (isPhoto(artShown()) ? '' : '\n\nThis card has no photo. It shows ' + (artShown() ? 'a painted picture.' : 'the built-in illustration.')))) return;
      const data = await cardAction('Approving...', 'approve', { revision: card.revision, delivery: card.nextDelivery });
      if (!data || !data.ok) return;
      acceptCard(data.card);
      cardMessage('✓ Card approved. Nothing was sent or shared.');
    }

    async function refreshCard() {
      if (cardUnsaved() && !confirm('Your unsaved changes to the card stay in the form. Continue?')) return;
      const edits = cardUnsaved() ? cardEdits() : null;
      const data = await cardAction('Updating the card from the order...', 'refresh', { revision: card.revision });
      if (!data || !data.ok) return;
      acceptCard(data.card, edits);
      cardMessage('✓ The card now uses the order\'s current title, lyrics and version. Check the greeting still fits.');
    }

    async function shareCard() {
      if (!confirm((card.share ? 'Replace the private link?\n\nThe old link stops working.' : 'Turn on a private link for this card?') +
        '\n\nAnyone who has the link can see the names, greeting and lyrics and ' + (card.delivery === 'hosted' ? 'play and download the song' : 'play the song on Suno') + ', without signing in. The link is not sent to anyone. You can turn it off at any time.')) return;
      const data = await cardAction('Making the link...', 'share', { revision: card.revision });
      if (!data || !data.ok) return;
      acceptCard(data.card);
      byId('cardLink').value = data.link;
      byId('cardLinkMail').href = 'mailto:?subject=' + encodeURIComponent('A song for you') + '&body=' + encodeURIComponent(LINK_TEXT + '\n\n' + data.link);
      byId('cardLinkText').href = 'sms:?&body=' + encodeURIComponent(LINK_TEXT + ' ' + data.link);
      byId('cardLinkShare').hidden = !navigator.share;
      byId('cardLinkBox').hidden = false;
      cardMessage('✓ Private link is on. Copy it below. It was not sent to anyone.');
    }

    const LINK_TEXT = 'A song was written for you. Open the card here:';
    function forgetLink() {
      byId('cardLink').value = '';
      byId('cardLinkBox').hidden = true;
      for (const id of ['cardLinkMail', 'cardLinkText']) byId(id).removeAttribute('href');
    }

    async function copyLink() {
      try {
        await navigator.clipboard.writeText(byId('cardLink').value);
        cardMessage('✓ Link copied. It was not sent to anyone.');
      } catch (err) {
        byId('cardLink').focus();
        byId('cardLink').select();
        cardMessage('The browser did not allow copying. The link is selected, so copy it from there.');
      }
    }

    function shareLink() {
      navigator.share({ title: 'A song for you', url: byId('cardLink').value }).catch(() => {});
    }

    async function revokeCard() {
      if (!confirm('Turn off the private link? Anyone who has it will no longer be able to open the card.' + (card.share.hosted ? ' A song address already given out can keep working for up to 10 minutes, and copies already downloaded cannot be taken back.' : ''))) return;
      const data = await cardAction('Turning the link off...', 'revoke');
      if (!data || !data.ok) return;
      forgetLink();
      acceptCard(data.card, cardUnsaved() ? cardEdits() : null);
      cardMessage('✓ The private link is off.');
    }

    // Ask for the photo described in the form. The admin has already agreed to pay.
    // describe is what it shows, for screen readers, when that isn't in the form yet.
    async function startPhoto(describe) {
      const request = loadRequest;
      const edits = cardEdits();
      artPending = true;
      const data = await cardAction('Starting the photo...', 'art-ticket', { last: lastJob('art'), design: { ...edits.design, ...(describe && { artDescription: describe }) } });
      if (!data) return;
      if (!data.ok) { artPending = false; return cardButtons(); }
      let started = false;
      try {
        const res = await fetch('/api/make-card-art', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderNumber: loadedOrder, ticket: data.ticket })
        });
        started = res.ok;
      } catch (err) { /* checking below shows whether it began */ }
      if (request !== loadRequest) return;
      artPending = false;
      card.jobs = data.card.jobs;
      cardMessage(started ? 'OpenAI is making your photo. This can take a few minutes. You can keep editing, or leave and come back.' : 'The photo may not have started. Checking...');
      watchArt();
      cardButtons();
    }

    // Read-only checks while a picture is being made, or a greeting asked for elsewhere is written
    function watchArt() {
      clearTimeout(artTimer);
      const running = (job) => job && job.status === 'running';
      if (!card || !(running(card.jobs.art) || running(card.jobs.text))) return;
      const key = cardKey;
      artTimer = setTimeout(async () => {
        const data = await cardRequest().catch(() => ({}));
        if (key !== cardKey || !card) return;
        if (cardBusy || !data.card) return watchArt();
        const wasPainting = running(card.jobs.art);
        const before = card.arts.length;
        if (JSON.stringify(data.card) === JSON.stringify(card)) return watchArt();
        acceptCard(data.card, cardUnsaved() ? cardEdits() : null);
        if (wasPainting && !running(card.jobs.art)) {
          if (card.arts.length > before) {
            const art = card.arts.at(-1);
            pickArt(art.id);
            if (art.description) byId('artDescription').value = art.description;
            cardMessage('✓ Your new photo is ready and shown in the preview. Press SAVE DRAFT to use it.');
            cardButtons();
            previewCard();
          } else cardMessage(card.jobs.art.error || 'No photo was made.', 'bad');
        }
      }, 4000);
    }

    // --- Hosted MP3 ---
    const clock = (seconds) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    const keepEdits = () => cardUnsaved() ? cardEdits() : null;
    const mp3Url = (id) => '/api/card-audio?orderNumber=' + encodeURIComponent(card.orderNumber) + '&id=' + encodeURIComponent(id);

    function showMp3() {
      const uploads = card.uploads.filter((item) => item.takeId === card.source.takeId || (card.audio && card.audio.id === item.id));
      // Rebuilding would stop a song that is playing, so only do it for news
      const key = JSON.stringify([card.orderNumber, uploads, card.audio, card.status, card.delivery, card.nextDelivery, mp3Storage]);
      if (key === mp3Shown) return;
      mp3Shown = key;
      byId('mp3State').hidden = card.delivery !== 'hosted';
      byId('mp3Now').textContent = MODE_NAMES[mp3Storage.mode] + '. ' +
        (card.delivery === 'hosted' ? 'This card plays its own hosted MP3 (' + clock(card.audio.seconds) + ') and offers it as a download.'
          : 'This card uses Suno\'s player and link, with no download.' +
            (mp3Storage.mode === 'hosted' && !card.audio ? ' It has no accepted MP3 yet.' : card.audio ? ' The MP3 you accepted is kept, but recipients do not get it.' : '')) +
        (playerChanged() ? ' That is what you approved. The mode is different now: approving again would switch it to ' + PLAYS[card.nextDelivery] + '.' : '');
      byId('mp3Setup').hidden = mp3Storage.ready;
      byId('mp3Setup').textContent = mp3Storage.ready ? '' : 'MP3 storage is not configured on this version of the site, so uploads are off.' + (card.audio ? ' Until it is, the card falls back to Suno\'s player.' : '');
      byId('mp3New').hidden = !mp3Storage.ready;
      byId('mp3Suno').hidden = !card.audio;
      const take = takeName(card.source.takeId);
      byId('mp3FileLabel').textContent = 'MP3 file of ' + take;
      byId('mp3RightText').textContent = 'This file is ' + take + ' of "' + card.source.title + '", the version selected for this card.';
      byId('mp3List').replaceChildren(...uploads.map((item) => {
        const used = card.audio && card.audio.id === item.id;
        const box = element('div', 'mp3' + (used ? ' used' : ''), '');
        const about = item.status === 'ready' ? clock(item.seconds) + ', ' : '';
        box.append(element('p', '', (used ? '✓ Accepted for this card. ' : item.status === 'ready' ? 'Checked, not accepted. ' : item.status === 'pending' ? 'Not finished. ' : 'Refused. ') +
          take + ', ' + about + (item.bytes / 1048576).toFixed(1) + ' MB, ' + centralTime(item.startedAt)));
        if (item.error) box.append(element('p', '', item.error));
        if (item.status === 'ready' && mp3Storage.ready) {
          const song = document.createElement('audio');
          song.controls = true;
          song.preload = 'none';
          song.src = mp3Url(item.id);
          song.setAttribute('aria-label', 'Listen to this upload');
          box.append(song);
        }
        const actions = element('div', 'actions', '');
        const add = (text, tone, run) => {
          const button = element('button', 'btn btn-small ' + tone, text);
          button.type = 'button';
          button.addEventListener('click', run);
          actions.append(button);
        };
        if (item.status === 'ready' && !used) add('USE THIS MP3', 'btn-primary', () => useMp3(item));
        if (item.status === 'pending') add('Check this upload', 'btn-quiet', () => checkMp3(item.id));
        if (!used) add('Remove', 'btn-quiet', () => removeMp3(item));
        box.append(actions);
        return box;
      }));
    }

    function mp3Buttons() {
      const off = cardBusy || mp3Sending;
      const stale = card.stale.length > 0;
      byId('mp3Upload').disabled = off || stale || !mp3Storage.ready;
      byId('mp3File').disabled = off;
      byId('mp3Suno').disabled = off;
      for (const button of byId('mp3List').querySelectorAll('button')) button.disabled = off || (stale && button.textContent === 'USE THIS MP3');
    }

    async function uploadMp3() {
      const file = byId('mp3File').files[0];
      if (!file) return cardMessage('Choose an MP3 file first.', 'bad');
      if (!byId('mp3Right').checked || !byId('mp3Rights').checked) return cardMessage('Tick both boxes to confirm the version and the rights.', 'bad');
      if (file.size > 30 * 1024 * 1024) return cardMessage('This file is too large. The most is 30 MB.', 'bad');
      const request = loadRequest;
      const data = await cardAction('Getting ready to upload...', 'audio-start', { size: file.size, type: 'audio/mpeg', rightVersion: true, rights: true });
      if (!data || !data.ok) return;
      acceptCard(data.card, keepEdits());
      mp3Sending = true;
      cardButtons();
      cardMessage('Uploading. Keep this page open...');
      const progress = byId('mp3Progress');
      progress.hidden = false;
      progress.value = 0;
      const sent = await new Promise((resolve) => {
        const upload = new XMLHttpRequest();
        upload.open('PUT', data.upload.url);
        upload.setRequestHeader('Content-Type', data.upload.type);
        upload.setRequestHeader('Cache-Control', 'max-age=3600');
        upload.upload.addEventListener('progress', (event) => { if (event.lengthComputable) progress.value = event.loaded / event.total * 100; });
        upload.addEventListener('load', () => resolve(upload.status >= 200 && upload.status < 300));
        upload.addEventListener('error', () => resolve(false));
        upload.send(file);
      });
      mp3Sending = false;
      progress.hidden = true;
      // Another order is open now. This upload can be checked when its order is opened again.
      if (request !== loadRequest) return;
      cardButtons();
      // Even a failed answer can hide a finished upload, so look at what arrived.
      if (await checkMp3(data.upload.id, sent)) {
        byId('mp3File').value = '';
        byId('mp3Right').checked = byId('mp3Rights').checked = false;
        byId('mp3New').open = false;
      }
    }

    async function checkMp3(id, sent) {
      const data = await cardAction('Checking the file that arrived...', 'audio-finish', { id });
      if (!data) return false;
      if (!data.ok) {
        if (data.code === 'not_arrived' && sent === false) cardMessage('The upload did not get through. Check your connection and try again.', 'bad');
        return false;
      }
      acceptCard(data.card, keepEdits());
      if (data.error) { cardMessage(data.error, 'bad'); return false; }
      cardMessage('✓ MP3 uploaded and checked. Listen to it below, then press USE THIS MP3.');
      return true;
    }

    async function useMp3(item) {
      if (!confirm(item ? 'Use this MP3 on the card?\n\nOnly continue if you listened and it is ' + takeName(card.source.takeId) + '. ' + (mp3Storage.mode === 'hosted' ? 'Recipients will be able to play and download it.' : 'This site is in Testing Mode, so recipients keep getting Suno\'s player for now.') + '\n\nThe card becomes a draft and needs approving again. An existing private link does not change.'
        : 'Go back to Suno\'s player?\n\nThe MP3 is kept. The card becomes a draft and needs approving again. An existing private link does not change.')) return;
      const data = await cardAction('Saving...', 'audio-use', { id: item && item.id, revision: card.revision });
      if (!data || !data.ok) return;
      acceptCard(data.card, keepEdits());
      cardMessage(item ? (card.delivery === 'hosted' ? '✓ The card now plays the hosted MP3. Review it, then approve.' : '✓ MP3 accepted. In Testing Mode the card still uses Suno\'s player. Review it, then approve.') : '✓ The card uses Suno\'s player again. Review it, then approve.');
    }

    async function removeMp3(item) {
      if (!confirm('Remove this upload? The file is deleted from storage.')) return;
      const data = await cardAction('Removing...', 'audio-remove', { id: item.id });
      if (!data || !data.ok) return;
      acceptCard(data.card, keepEdits());
      cardMessage('✓ Upload removed.');
    }

    // --- Testing or Hosted Audio Mode ---
    let audioMode = null;

    function showMode(next, note) {
      audioMode = next;
      const place = next.environment === 'preview' ? 'previews' : 'the live site';
      const other = next.environment === 'preview' ? 'The live site has' : 'Previews have';
      byId('modeNow').textContent = MODE_NAMES[next.mode] + ' is on for ' + place + '. ' +
        (next.mode === 'testing' ? 'Song Cards play in Suno\'s own player and link to Suno. Nothing is downloaded or imported.'
          : next.storage.ready ? 'A card you approve plays the MP3 you accepted for it. Without one, it uses Suno\'s player.'
          : 'But MP3 storage is not configured on this version, so every card uses Suno\'s player.');
      byId('modeWhere').textContent = other + ' a separate setting. Changing the mode does not publish the site, change any card, or send anything.';
      byId('modeStorage').textContent = note || (next.storage.ready ? 'MP3 storage has settings. They have not been tried yet: press Check storage.' : 'MP3 storage is not configured on this version of the site, so Hosted Audio Mode cannot be turned on.');
      byId('modeCheck').hidden = !next.storage.ready;
      byId('modeTesting').hidden = next.mode !== 'hosted';
      byId('modeHosted').hidden = next.mode === 'hosted';
      byId('modeOn').disabled = byId('modeConfirm').disabled = !next.storage.ready;
      byId('modeConfirm').value = '';
    }

    async function modeRequest(body) {
      for (const id of ['modeCheck', 'modeTesting', 'modeOn']) byId(id).disabled = true;
      try {
        const res = await fetch('/api/audio-mode', body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return data;
      } catch (err) {
        byId(audioMode ? 'modeStorage' : 'modeNow').textContent = err.message || 'The audio mode could not be read. Reload to try again.';
        return null;
      } finally {
        byId('modeCheck').disabled = byId('modeTesting').disabled = false;
        byId('modeOn').disabled = !audioMode || !audioMode.storage.ready;
      }
    }

    async function loadMode() {
      const data = await modeRequest();
      if (data) showMode(data);
    }

    async function checkStorage() {
      const data = await modeRequest({ action: 'check' });
      if (data) showMode(data, '✓ The private storage bucket "' + data.storage.bucket + '" answered and is set up correctly. Nothing was uploaded.');
    }

    async function setMode(mode) {
      const typed = byId('modeConfirm').value.trim();
      if (mode === 'hosted' && typed !== 'HOSTED') { byId('modeStorage').textContent = 'Type HOSTED to confirm. Nothing was changed.'; return; }
      if (mode === 'testing' && !confirm('Go back to Testing Mode?\n\nCards you approve from now on use Suno\'s player. Approved cards and their links stay as they are.')) return;
      const data = await modeRequest({ action: 'set', mode, current: audioMode.mode, ...(mode === 'hosted' && { confirm: typed }) });
      if (!data) return;
      showMode(data, mode === 'hosted' ? '✓ Turned on. The private storage bucket was checked first.' : '✓ Changed.');
      // The open card may play differently once approved again
      if (card && !cardBusy) loadCard(keepEdits());
    }

    for (const id of [...Object.values(GREETING_FIELDS), ...Object.values(DESIGN_FIELDS)]) byId(id).addEventListener('input', cardChanged);
    window.addEventListener('resize', () => { if (card) previewSize(byId('previewWide').getAttribute('aria-pressed') === 'true'); });
    window.addEventListener('beforeunload', (event) => { if (cardUnsaved() || mp3Sending) event.preventDefault(); });
`
