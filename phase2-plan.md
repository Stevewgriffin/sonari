# Phase 2: Production Suno Integration

## Overview
Fully automated song creation pipeline with admin review and approval before Suno download.

## Order Flow

```
1. FORM SUBMITTED (existing)
   └─ Create Order #0001
   └─ Run Claude to generate lyrics, title, prompt
   
2. AWAITING APPROVAL (admin dashboard)
   └─ Show lyrics + title + suno prompt
   └─ [CREATE] button enabled
   
3. SUNO GENERATION
   └─ [CREATE] clicked → submit to Suno (no credit cost)
   └─ Poll Suno for status
   └─ Status: "Generating..."
   
4. AWAITING DOWNLOAD APPROVAL (admin dashboard)
   └─ Show song preview (from Suno)
   └─ [REJECT] or [APPROVE & DOWNLOAD]
   
5. DOWNLOAD (costs 1 credit)
   └─ [APPROVE & DOWNLOAD] clicked
   └─ Submits to Suno API (uses 1 download credit)
   └─ Downloads MP3 to ~/sonari/orders/0001-emma-birthday/song.mp3
   └─ Commits to git
   
6. COMPLETE
   └─ Archive Order #0001
   └─ Ready for delivery to customer
```

## Order Structure

```json
{
  "orderNumber": 1,
  "status": "awaiting-approval|generating|awaiting-download|complete|rejected",
  "createdAt": "2025-01-15T10:30:00Z",
  "formData": { /* all 23 form fields */ },
  "lyrics": "...",
  "title": "...",
  "sunoPrompt": "...",
  "sunoSongId": "song_123abc",
  "sunoDownloadUrl": "https://...",
  "downloadedAt": "2025-01-15T12:00:00Z",
  "filePath": "~/sonari/orders/0001-emma-birthday/",
  "customerEmail": "..."
}
```

## Components to Build

### Backend Functions
- `/api/suno-oauth-init` - Start OAuth flow
- `/api/suno-oauth-callback` - Capture token, store encrypted
- `/api/create-order` - Create new order with number
- `/api/submit-to-suno` - Submit lyrics to Suno
- `/api/check-song-status` - Poll Suno for status
- `/api/download-song` - Download MP3 (costs credit)
- `/api/list-orders` - For dashboard

### Admin Dashboard
- `/admin/` - Main dashboard
  - Pending approval (awaiting-approval)
  - Generating (generating)
  - Ready to download (awaiting-download)
  - Complete (complete)
  
- `/admin/order/[number]` - Order detail view
  - Lyrics preview
  - [CREATE] button
  - Song player (once generated)
  - [REJECT] [APPROVE & DOWNLOAD] buttons

### Storage
- Orders stored: `orders/[orderNumber]-[recipient-lowercase]/`
- Files: order.json, lyrics.txt, prompt.txt, song.mp3
- Committed to git for backup + sync to Mac

## Suno OAuth Flow

1. Admin clicks "Connect Suno" in dashboard
2. Opens sign-in page (Suno)
3. Admin signs in (you approve in browser)
4. Callback captures refresh token
5. Backend stores encrypted on Netlify
6. Token auto-refreshes when needed

## Security

- Tokens encrypted at rest (using crypto)
- Dashboard password-protected
- Only admin can approve/download
- No tokens in logs

## Timeline

**Day 1:** Order system + dashboard skeleton  
**Day 2:** Suno OAuth flow  
**Day 3:** Song submission + status tracking  
**Day 4:** Download handler + git commits  
**Day 5:** Testing + refinement  
