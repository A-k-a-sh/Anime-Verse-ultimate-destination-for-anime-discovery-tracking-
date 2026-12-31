const crypto = require('crypto');
const mongoose = require('mongoose');
const CustomList = require('../models/CustomList');

const MAX_ITEMS = 100;

const generateSlug = (title) => {
  const base = String(title || 'list')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'list';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
};

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 12));
  return { page, limit, skip: (page - 1) * limit };
};

const sanitizeItems = (rawItems) => {
  if (!Array.isArray(rawItems)) return [];
  const seen = new Set();
  const result = [];

  for (const raw of rawItems) {
    if (!raw || result.length >= MAX_ITEMS) break;
    const malId = Number(raw.malId);
    if (!Number.isInteger(malId) || malId === 0) continue;
    const isManga = Boolean(raw.isManga);
    const key = `${isManga ? 'm' : 'a'}:${malId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    result.push({
      malId,
      isManga,
      title: String(raw.title || `${isManga ? 'Manga' : 'Anime'} #${malId}`).trim().slice(0, 250),
      imageUrl: raw.imageUrl ? String(raw.imageUrl).trim() : null,
      note: raw.note ? String(raw.note).trim().slice(0, 500) : '',
      order: result.length
    });
  }

  return result;
};

const formatList = (listDoc, currentUserId) => {
  const obj = typeof listDoc.toObject === 'function' ? listDoc.toObject() : { ...listDoc };
  const likes = Array.isArray(obj.likes) ? obj.likes : [];
  obj.likesCount = likes.length;
  obj.isLikedByCurrentUser = currentUserId
    ? likes.some((id) => id.toString() === currentUserId.toString())
    : false;
  return obj;
};

// @desc    Get public custom lists feed
// @route   GET /api/lists
// @access  Public (optionalAuth for like status)
const getPublicLists = async (req, res, next) => {
  try {
    const { sort = 'recent', search } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = { isPublic: true };
    if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } }
      ];
    }

    const totalResults = await CustomList.countDocuments(filter);
    let lists;

    if (sort === 'liked') {
      const aggregated = await CustomList.aggregate([
        { $match: filter },
        { $addFields: { likesCount: { $size: { $ifNull: ['$likes', []] } } } },
        { $sort: { likesCount: -1, createdAt: -1 } },
        { $skip: skip },
        { $limit: limit }
      ]);
      lists = await CustomList.populate(aggregated, {
        path: 'userId',
        select: 'username avatar'
      });
    } else {
      lists = await CustomList.find(filter)
        .populate('userId', 'username avatar')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);
    }

    const currentUserId = req.user?._id || null;
    res.json({
      success: true,
      data: lists.map((list) => formatList(list, currentUserId)),
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalResults / limit) || 1,
        totalResults,
        hasNextPage: page * limit < totalResults
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current user's custom lists
// @route   GET /api/lists/mine
// @access  Private
const getMyLists = async (req, res, next) => {
  try {
    const lists = await CustomList.find({ userId: req.user._id })
      .populate('userId', 'username avatar')
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      data: lists.map((list) => formatList(list, req.user._id))
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single custom list by ID or slug
// @route   GET /api/lists/:idOrSlug
// @access  Public (enforces isPublic or owner)
const getListByIdOrSlug = async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    const isObjectId = mongoose.Types.ObjectId.isValid(idOrSlug);

    let list = null;
    if (isObjectId) {
      list = await CustomList.findById(idOrSlug).populate('userId', 'username avatar');
    }
    if (!list) {
      list = await CustomList.findOne({ slug: String(idOrSlug).toLowerCase() })
        .populate('userId', 'username avatar');
    }

    if (!list) {
      return res.status(404).json({
        success: false,
        message: 'List not found'
      });
    }

    const ownerId = list.userId?._id || list.userId;
    const isOwner = req.user && ownerId && ownerId.toString() === req.user._id.toString();

    if (!list.isPublic && !isOwner) {
      return res.status(403).json({
        success: false,
        message: 'This list is private'
      });
    }

    const formatted = formatList(list, req.user?._id || null);
    formatted.items = [...(formatted.items || [])].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );

    res.json({
      success: true,
      data: formatted
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a custom list
// @route   POST /api/lists
// @access  Private
const createList = async (req, res, next) => {
  try {
    const { title, description = '', isPublic = true, isRanked = false, items = [] } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: 'List title is required'
      });
    }

    const trimmedTitle = String(title).trim();
    if (trimmedTitle.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'List title cannot exceed 100 characters'
      });
    }

    const sanitizedItems = sanitizeItems(items);
    const list = await CustomList.create({
      userId: req.user._id,
      title: trimmedTitle,
      slug: generateSlug(trimmedTitle),
      description: String(description || '').trim().slice(0, 1000),
      isPublic: Boolean(isPublic),
      isRanked: Boolean(isRanked),
      items: sanitizedItems
    });

    await list.populate('userId', 'username avatar');

    res.status(201).json({
      success: true,
      message: 'List created successfully',
      data: formatList(list, req.user._id)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a custom list (owner only)
// @route   PUT /api/lists/:id
// @access  Private
const updateList = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid list ID'
      });
    }

    const list = await CustomList.findById(id);
    if (!list) {
      return res.status(404).json({
        success: false,
        message: 'List not found'
      });
    }

    if (list.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this list'
      });
    }

    const { title, description, isPublic, isRanked, items } = req.body;

    if (title !== undefined) {
      const trimmedTitle = String(title).trim();
      if (!trimmedTitle) {
        return res.status(400).json({
          success: false,
          message: 'List title cannot be empty'
        });
      }
      if (trimmedTitle.length > 100) {
        return res.status(400).json({
          success: false,
          message: 'List title cannot exceed 100 characters'
        });
      }
      list.title = trimmedTitle;
    }

    if (description !== undefined) {
      list.description = String(description).trim().slice(0, 1000);
    }
    if (isPublic !== undefined) {
      list.isPublic = Boolean(isPublic);
    }
    if (isRanked !== undefined) {
      list.isRanked = Boolean(isRanked);
    }
    if (items !== undefined) {
      if (!Array.isArray(items)) {
        return res.status(400).json({
          success: false,
          message: 'Items must be an array'
        });
      }
      if (items.length > MAX_ITEMS) {
        return res.status(400).json({
          success: false,
          message: `A custom list cannot exceed ${MAX_ITEMS} items`
        });
      }
      list.items = sanitizeItems(items);
    }

    await list.save();
    await list.populate('userId', 'username avatar');

    res.json({
      success: true,
      message: 'List updated successfully',
      data: formatList(list, req.user._id)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a custom list (owner only)
// @route   DELETE /api/lists/:id
// @access  Private
const deleteList = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid list ID'
      });
    }

    const list = await CustomList.findById(id);
    if (!list) {
      return res.status(404).json({
        success: false,
        message: 'List not found'
      });
    }

    if (list.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this list'
      });
    }

    await list.deleteOne();

    res.json({
      success: true,
      message: 'List deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add an anime/manga item to a custom list (owner only)
// @route   POST /api/lists/:id/items
// @access  Private
const addListItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid list ID'
      });
    }

    const list = await CustomList.findById(id);
    if (!list) {
      return res.status(404).json({
        success: false,
        message: 'List not found'
      });
    }

    if (list.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this list'
      });
    }

    if (list.items.length >= MAX_ITEMS) {
      return res.status(400).json({
        success: false,
        message: `A custom list cannot exceed ${MAX_ITEMS} items`
      });
    }

    const malId = Number(req.body.malId);
    if (!Number.isInteger(malId) || malId === 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid malId is required'
      });
    }

    const isManga = Boolean(req.body.isManga);
    const exists = list.items.some(
      (item) => item.malId === malId && Boolean(item.isManga) === isManga
    );

    if (exists) {
      return res.status(400).json({
        success: false,
        message: 'Item is already in this list'
      });
    }

    list.items.push({
      malId,
      isManga,
      title: String(req.body.title || `${isManga ? 'Manga' : 'Anime'} #${malId}`)
        .trim()
        .slice(0, 250),
      imageUrl: req.body.imageUrl ? String(req.body.imageUrl).trim() : null,
      note: req.body.note ? String(req.body.note).trim().slice(0, 500) : '',
      order: list.items.length
    });

    await list.save();
    await list.populate('userId', 'username avatar');

    res.status(201).json({
      success: true,
      message: 'Item added to list',
      data: formatList(list, req.user._id)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove an anime/manga item from a custom list (owner only)
// @route   DELETE /api/lists/:id/items/:malId
// @access  Private
const removeListItem = async (req, res, next) => {
  try {
    const { id, malId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid list ID'
      });
    }

    const malIdNum = Number(malId);
    if (!Number.isInteger(malIdNum) || malIdNum === 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid malId is required'
      });
    }

    const list = await CustomList.findById(id);
    if (!list) {
      return res.status(404).json({
        success: false,
        message: 'List not found'
      });
    }

    if (list.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this list'
      });
    }

    const hasTypeFilter = req.query.isManga !== undefined;
    const targetIsManga = req.query.isManga === 'true';

    const originalLength = list.items.length;
    const filtered = list.items.filter((item) => {
      if (item.malId !== malIdNum) return true;
      if (hasTypeFilter) {
        return Boolean(item.isManga) !== targetIsManga;
      }
      return false;
    });

    if (filtered.length === originalLength) {
      return res.status(404).json({
        success: false,
        message: 'Item not found in this list'
      });
    }

    list.items = filtered.map((item, idx) => ({
      malId: item.malId,
      isManga: item.isManga,
      title: item.title,
      imageUrl: item.imageUrl,
      note: item.note,
      order: idx
    }));

    await list.save();
    await list.populate('userId', 'username avatar');

    res.json({
      success: true,
      message: 'Item removed from list',
      data: formatList(list, req.user._id)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle like on a custom list (atomic $addToSet / $pull)
// @route   POST /api/lists/:id/like
// @access  Private
const toggleLikeList = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid list ID'
      });
    }

    const existing = await CustomList.findById(id).select('userId isPublic likes');
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'List not found'
      });
    }

    const isOwner = existing.userId.toString() === req.user._id.toString();
    if (!existing.isPublic && !isOwner) {
      return res.status(403).json({
        success: false,
        message: 'Cannot like a private list'
      });
    }

    const userId = req.user._id;
    const alreadyLiked = existing.likes.some((uid) => uid.toString() === userId.toString());

    const update = alreadyLiked
      ? { $pull: { likes: userId } }
      : { $addToSet: { likes: userId } };

    const updated = await CustomList.findByIdAndUpdate(id, update, { new: true }).select('likes');

    res.json({
      success: true,
      data: {
        isLikedByCurrentUser: !alreadyLiked,
        likesCount: updated ? updated.likes.length : 0
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPublicLists,
  getMyLists,
  getListByIdOrSlug,
  createList,
  updateList,
  deleteList,
  addListItem,
  removeListItem,
  toggleLikeList
};
