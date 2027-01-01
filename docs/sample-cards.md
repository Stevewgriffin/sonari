# Adding real content to the sample cards

The four cards under "Experience a Sonari" are set in `src/data/samples.js`. They are separate from orders: nothing is read from an order, a customer's card or private storage, and no customer can appear there unless someone types them in.

This repository and the files in `public/` are public. Add only what may be published for good.

| Part | What to supply | Where it goes |
| --- | --- | --- |
| Title and greeting | Final wording. Then set `provisional: false`. | `title`, `greeting` |
| Photo | Portrait, about 5:7, at least 1200 px wide, WebP or JPEG, plus one sentence describing it | `public/samples/<slug>.webp`, then `image: { src: '/samples/<slug>.webp', alt: '...' }` |
| Lyrics | The approved words as plain text | `lyrics` |
| Audio | The finished MP3 | `public/samples/<slug>.mp3`, then `audio: { src: '/samples/<slug>.mp3' }` |

The slugs are `remembrance`, `anniversary`, `recognition` and `valentine`. Each part works without the others. A missing one is labelled on the page, and no player is shown until there is a recording.

## Before adding anything

1. The person who ordered the song, and anyone named or pictured, agrees in writing to its use in marketing.
2. The photo is yours or licensed for commercial web use.
3. The Suno plan used for the song allows this commercial use.
4. Remove names, dates and tags from the MP3's and photo's details.

## Audio in private storage instead

A file in `public/` can be downloaded by anyone. Private Supabase Storage is not set up yet (see `mp3-storage-setup.md`), so there is no dashboard upload for samples. If one is added later, it should use its own bucket, its own marketing approval and its own address, never a customer's `/card/` link.
