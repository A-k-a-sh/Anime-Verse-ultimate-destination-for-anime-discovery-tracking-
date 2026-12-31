const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/adminCheck');
const {
  searchManga,
  getMangaById,
  refreshMangaById,
  refreshMangaChapters,
  getMangaPictures,
  getMangaCharacters,
  getMangaRecommendations,
  getMangaRelations,
  getMangaExtras,
  getTopManga,
  getTrendingManga,
  getRandomManga,
  getMangaChapters,
  getChapterPages,
  proxyMangaImage
} = require('../controllers/mangaController');

router.get('/search', searchManga);
router.get('/top', getTopManga);
router.get('/trending', getTrendingManga);
router.get('/random', getRandomManga);
router.get('/proxy-image', proxyMangaImage);
router.post('/:id/refresh', protect, requireAdmin, refreshMangaById);
router.post('/:id/refresh-chapters', protect, requireAdmin, refreshMangaChapters);
router.get('/:id/chapters', getMangaChapters);
router.get('/:id/chapter/:chapterNumber', getChapterPages);
router.get('/:id/pictures', getMangaPictures);
router.get('/:id/characters', getMangaCharacters);
router.get('/:id/recommendations', getMangaRecommendations);
router.get('/:id/relations', getMangaRelations);
router.get('/:id/extras', getMangaExtras);
router.get('/:id', getMangaById);
router.get('/', searchManga);

module.exports = router;
