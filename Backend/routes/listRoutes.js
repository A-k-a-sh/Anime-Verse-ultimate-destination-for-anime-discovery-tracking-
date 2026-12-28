const express = require('express');
const router = express.Router();
const {
  getPublicLists,
  getMyLists,
  getListByIdOrSlug,
  createList,
  updateList,
  deleteList,
  addListItem,
  removeListItem,
  toggleLikeList
} = require('../controllers/listController');
const { protect, optionalAuth } = require('../middleware/auth');

// Public feed & current user's lists (keep /mine before /:idOrSlug)
router.get('/', optionalAuth, getPublicLists);
router.get('/mine', protect, getMyLists);
router.get('/:idOrSlug', optionalAuth, getListByIdOrSlug);

// CRUD routes
router.post('/', protect, createList);
router.put('/:id', protect, updateList);
router.delete('/:id', protect, deleteList);

// Item management
router.post('/:id/items', protect, addListItem);
router.delete('/:id/items/:malId', protect, removeListItem);

// Like toggle
router.post('/:id/like', protect, toggleLikeList);

module.exports = router;
