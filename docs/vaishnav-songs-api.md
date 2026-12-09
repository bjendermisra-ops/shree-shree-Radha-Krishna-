# Vaishnav Songs API v1
This is an independent, read-only API for licensed temple content, not an official VS Nectar API. No provider content is imported yet. Request an approved structured export and audio hosting/offline permission from the provider. Normalize it to server/vaishnav-song-catalog.js. Do not place access tokens or private permission documents in public responses. The reference is an internal approval identifier, not the permission document.

Endpoints (GET):
- /api/vaishnav-songs?mode=health
- /api/vaishnav-songs?q=...&lang=hi&limit=50&offset=0
- /api/vaishnav-songs?mode=song&id=...
- /api/vaishnav-songs?mode=offline&limit=10&offset=0

Offline mode returns approved offline text and only recordings permitted for offline download. Streaming-only recordings can be displayed in song detail but must not be downloaded by the Android client. Actual files remain on the approved media host; this API is not an arbitrary URL proxy.

Catalog shape:
```js
export default {
 schema: 1, revision: "2026-12-09-1", source: "Authorized source",
 approvedAudioHosts: ["media.example.org"],
 songs: [{
  id: "example-song", titles: {en:"Example title",hi:"उदाहरण"},
  author: "Author", category: "Temple Songs",
  permission: {approved:false,redistribute:false,monetized:false,offline:false,reference:"approval-record-id",attribution:"Rights holder"},
  verses: [{lyrics:{en:"Example text"},translations:{hi:"उदाहरण"},wordMeanings:{en:"Example meaning"}}],
  tracks: [{id:"example-recording",performer:"Performer",url:"https://media.example.org/example.mp3",
  permission:{approved:false,redistribute:false,monetized:false,offline:false,reference:"audio-approval-id",attribution:"Recording owner"},
  cues:[{verse:1,ms:0}]}]
 }]
};
```
Example only; all rights flags intentionally false. Set true only where actual approval covers the stated use. Keep stable IDs, increase revision for every content change, use immutable versioned media URLs. Optional bytes and sha256 support native integrity checks. Use ETag for refresh, keep last successful catalog locally, paginate downloads. Test with node scripts/verify-vaishnav-songs.mjs. Android integration and provider-specific import mapping are separate future work, requiring the actual export schema.
