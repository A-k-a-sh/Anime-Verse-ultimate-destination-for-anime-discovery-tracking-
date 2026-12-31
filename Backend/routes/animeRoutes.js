const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { isAdmin, requireAdmin } = require('../middleware/adminCheck');
const {
  getAllAnime,
  searchAnime,
  getAnimeById,
  refreshAnimeById,
  getAnimePictures,
  getAnimeCharacters,
  getAnimeStaff,
  getAnimeEpisodes,
  getPersonalizedRecommendations,
  getAnimeRecommendations,
  getAnimeRelations,
  getAnimeExtras,
  getAnimeReviews,
  getSeasonalAnime,
  getTopAnime,
  getTrendingAnime,
  getAiringAnime,
  getRandomAnime,
  syncAiringAnime
} = require('../controllers/animeController');
const {
  getAnimeStreamSource,
  proxyStream
} = require('../controllers/streamingController');

// Streaming routes
router.get('/proxy-stream', proxyStream);

// Require either CRON_SECRET bearer token or authenticated admin user
const requireCronOrAdmin = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const tokenBuf = Buffer.from(token);
    const secretBuf = Buffer.from(cronSecret);
    if (tokenBuf.length === secretBuf.length && crypto.timingSafeEqual(tokenBuf, secretBuf)) {
      return next();
    }
  }

  return protect(req, res, () => {
    if (!isAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Admin access or valid CRON_SECRET required'
      });
    }
    next();
  });
};

// Order matters: specific routes before :id parameter routes
router.get('/search', searchAnime);
router.get('/top', getTopAnime);
router.get('/trending', getTrendingAnime);
router.get('/airing', getAiringAnime);
router.get('/random', getRandomAnime);
router.get('/recommendations/for-me', protect, getPersonalizedRecommendations);
router.get('/sync-airing', requireCronOrAdmin, syncAiringAnime);
router.post('/sync-airing', requireCronOrAdmin, syncAiringAnime);
router.get('/seasonal/:year/:season', getSeasonalAnime);
router.get('/:id/pictures', getAnimePictures);
router.get('/:id/characters', getAnimeCharacters);
router.get('/:id/staff', getAnimeStaff);
router.get('/:id/episodes', getAnimeEpisodes);
router.get('/:id/stream/:episode', getAnimeStreamSource);
router.get('/:id/recommendations', getAnimeRecommendations);
router.get('/:id/relations', getAnimeRelations);
router.get('/:id/extras', getAnimeExtras);
router.post('/:id/refresh', protect, requireAdmin, refreshAnimeById);
router.get('/:id/reviews', getAnimeReviews);
router.get('/:id', getAnimeById);
router.get('/', getAllAnime);

module.exports = router;
