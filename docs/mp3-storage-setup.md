# Setting up MP3 storage

Song Cards can play and offer a download of an MP3 kept in private Supabase Storage. Until the steps below are done, the dashboard says "MP3 storage is not configured" and cards use Suno's player.

Never paste a key into a chat, a commit, an issue or a file in this repository.

## 1. Private buckets

In Supabase, open **Storage** and create two buckets:

| Name | Used by |
| --- | --- |
| `sonari-songs-preview` | Netlify previews |
| `sonari-songs` | The live site |

For both:

- Public bucket: **off**
- Restrict file size: **on**, 30 MB or less
- Restrict MIME types: **on**, exactly `audio/mpeg`

Add no storage policies. Only the server's key opens these buckets. Before every upload the site checks these settings and refuses if any is different.

A separate Supabase project for previews is safer still: a secret key can open every bucket in its project.

## 2. A new secret key

An older Supabase key for this project was exposed. This feature does not read `supabase_api` or `supabaseurl`, and it refuses old-style keys.

1. In Supabase, open **Settings > API Keys** and create a new **secret key** (it starts with `sb_secret_`). Name it for this use, for example `sonari_song_storage`.
2. Move anything else that still uses the old `anon` or `service_role` keys to new keys.
3. Disable the legacy keys on the same page.
4. Follow Supabase's guide to revoke the old JWT secret. Disabling the keys alone does not finish the job: https://supabase.com/docs/guides/security/rotate-leaked-api-keys

## 3. Netlify environment variables

In Netlify, under **Project configuration > Environment variables**:

| Name | Value | Secret |
| --- | --- | --- |
| `SONARI_STORAGE_URL` | `https://<project-ref>.supabase.co` | no |
| `SONARI_STORAGE_SECRET_KEY` | the new `sb_secret_...` key | **yes** |

Set them for **Deploy Previews** first. Add **Production** only when the live site should use them. Then deploy again, because a deploy keeps the settings it was built with.

## 4. Turn on Hosted Audio Mode

Settings alone change nothing for recipients. In the dashboard, **Song Card audio** shows one of two modes:

| Mode | What a newly approved card plays |
| --- | --- |
| Testing Mode (the default) | Suno's own player, with a link to Suno. Nothing is downloaded or imported. |
| Hosted Audio Mode | The MP3 an admin uploaded, checked and accepted for that card, with a download. A card without one still uses Suno's player. |

To switch, press **Check storage**, open **Switch to Hosted Audio Mode** and type `HOSTED`. The site asks storage itself for the private bucket first and refuses if it is missing, public or wrongly limited.

The mode is not a deployment:

- Previews and the live site each have their own mode. Changing one never changes the other, and publishing the site does not carry a preview's mode over.
- All previews share one mode, because they share one set of preview data.
- A mode change publishes nothing, sends nothing and changes no card.

Approval fixes how a card plays its song. Changing the mode or replacing the MP3 leaves an approved card's existing link as it was. To move a card to the current mode, approve it again and make a new link.

If the storage settings are later removed, hosted cards fall back to Suno's player until they return.

## Replacing the key later

Create a second secret key in Supabase, update `SONARI_STORAGE_SECRET_KEY`, deploy, check that a song plays, then delete the old key.

## Good to know

- A song address lasts 10 minutes and a download address 2 minutes. Turning a card's link off stops new ones at once, but one already given out works until it ends. Downloaded copies cannot be taken back.
- Files that are refused, replaced before use or removed are deleted, and checked again on the next MP3 action for that order. An upload that is started and never followed by another action can leave one file behind.
- Supabase charges for storage and for data sent to listeners according to its plan.
