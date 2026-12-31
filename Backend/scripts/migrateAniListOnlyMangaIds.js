/**
 * One-time safe migration script to fix old Watchlist & CustomList manga entries
 * that stored a positive AniList ID (when AniList idMal was null) and now collide
 * with an unrelated MAL manga sharing the same integer.
 *
 * Usage (dry-run by default — prints planned changes without modifying DB):
 *   node Backend/scripts/migrateAniListOnlyMangaIds.js
 *
 * Apply changes to MongoDB:
 *   node Backend/scripts/migrateAniListOnlyMangaIds.js --apply
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const axios = require('axios');
const Watchlist = require('../models/Watchlist');
const CustomList = require('../models/CustomList');

const APPLY = process.argv.includes('--apply');
const ANILIST_URL = process.env.ANILIST_API_URL || 'https://graphql.anilist.co';

const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const titlesMatch = (savedTitle, media) => {
  if (!savedTitle || !media) return false;
  const target = normalize(savedTitle);
  if (!target) return false;
  const candidates = [
    media.title?.english,
    media.title?.romaji,
    media.title?.native,
    ...(Array.isArray(media.synonyms) ? media.synonyms : [])
  ]
    .map(normalize)
    .filter(Boolean);
  return candidates.includes(target);
};

async function checkCollision(id) {
  const query = `
    query ($id: Int) {
      byAniList: Media(id: $id, type: MANGA) {
        id idMal title { english romaji native } synonyms
      }
      byMal: Media(idMal: $id, type: MANGA) {
        id idMal title { english romaji native } synonyms
      }
    }
  `;
  const res = await axios.post(
    ANILIST_URL,
    { query, variables: { id } },
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
      // AniList returns HTTP 404 when either aliased Media() lookup is not found,
      // while still returning valid JSON for the other alias in res.data.data.
      validateStatus: (s) => s < 500 && s !== 429
    }
  );
  return res.data?.data || {};
}

async function main() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/anime-site';

  await mongoose.connect(mongoUri);
  console.log(`Connected to MongoDB. Mode: ${APPLY ? 'APPLY (writing changes)' : 'DRY-RUN (read-only)'}`);

  // Gather unique positive manga IDs from Watchlist and CustomList
  const watchlistEntries = await Watchlist.find({ isManga: true, malId: { $gt: 0 } });
  const customLists = await CustomList.find({ 'items.isManga': true, 'items.malId': { $gt: 0 } });

  const candidates = new Map(); // malId -> Set of saved titles
  const addCandidate = (id, title) => {
    if (!id || id <= 0) return;
    if (!candidates.has(id)) candidates.set(id, new Set());
    if (title) candidates.get(id).add(title);
  };

  for (const w of watchlistEntries) {
    addCandidate(w.malId, w.animeData?.title || w.animeData?.titleEnglish || w.animeData?.titleRomaji);
  }
  for (const list of customLists) {
    for (const item of list.items) {
      if (item.isManga && item.malId > 0) {
        addCandidate(item.malId, item.title);
      }
    }
  }

  console.log(`Checking ${candidates.size} unique positive manga ID(s) against AniList...`);
  const idsToNegate = new Set();

  for (const [id, savedTitles] of candidates.entries()) {
    try {
      const { byAniList, byMal } = await checkCollision(id);
      if (!byAniList || byAniList.idMal !== null) continue; // not an AniList-only entry

      const matchesAniList = Array.from(savedTitles).some((t) => titlesMatch(t, byAniList));
      const matchesMal = byMal ? Array.from(savedTitles).some((t) => titlesMatch(t, byMal)) : false;

      if (matchesAniList && !matchesMal) {
        console.log(`  [COLLISION] ${id} -> ${-id} | saved titles: ${Array.from(savedTitles).join(', ')} | AniList: "${byAniList.title?.english || byAniList.title?.romaji}" | MAL: "${byMal?.title?.english || byMal?.title?.romaji || 'none'}"`);
        idsToNegate.add(id);
      }
      // Small delay to stay well under AniList's 90 req/min rate limit
      await new Promise((r) => setTimeout(r, 700));
    } catch (err) {
      console.warn(`  [SKIP] ID ${id}: ${err.message}`);
    }
  }

  if (idsToNegate.size === 0) {
    console.log('No colliding AniList-only manga IDs found.');
    await mongoose.disconnect();
    return;
  }

  let watchlistUpdated = 0;
  let listItemsUpdated = 0;

  for (const w of watchlistEntries) {
    if (!idsToNegate.has(w.malId)) continue;
    const newId = -w.malId;
    console.log(`  Watchlist ${w._id}: ${w.malId} -> ${newId} ("${w.animeData?.title || ''}")`);
    if (APPLY) {
      const exists = await Watchlist.findOne({ userId: w.userId, malId: newId, isManga: true });
      if (exists) {
        await Watchlist.deleteOne({ _id: w._id });
      } else {
        w.malId = newId;
        if (w.animeData && typeof w.animeData === 'object') {
          w.animeData = { ...w.animeData, malId: newId };
        }
        await w.save();
      }
    }
    watchlistUpdated++;
  }

  for (const list of customLists) {
    let changed = false;
    for (const item of list.items) {
      if (item.isManga && idsToNegate.has(item.malId)) {
        console.log(`  CustomList "${list.title}" (${list._id}): ${item.malId} -> ${-item.malId} ("${item.title}")`);
        if (APPLY) {
          item.malId = -item.malId;
        }
        changed = true;
        listItemsUpdated++;
      }
    }
    if (APPLY && changed) {
      await list.save();
    }
  }

  console.log(`\nSummary (${APPLY ? 'APPLIED' : 'DRY-RUN'}): ${watchlistUpdated} watchlist entries, ${listItemsUpdated} custom list items.`);
  if (!APPLY) {
    console.log('Re-run with --apply to write these updates to MongoDB.');
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
