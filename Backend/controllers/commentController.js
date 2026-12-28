const mongoose = require('mongoose');
const Comment = require('../models/Comment');

const parsePagination = (query) => {
  const pageNum = Math.max(1, parseInt(query.page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 20));
  return { pageNum, limitNum, skip: (pageNum - 1) * limitNum };
};

const fetchTopLevelComments = async (matchFilter, sort, skip, limitNum) => {
  if (sort === 'liked') {
    const aggFilter = { ...matchFilter };
    if (typeof aggFilter.animeId === 'string' && mongoose.Types.ObjectId.isValid(aggFilter.animeId)) {
      aggFilter.animeId = new mongoose.Types.ObjectId(aggFilter.animeId);
    }
    if (typeof aggFilter.mangaId === 'string' && mongoose.Types.ObjectId.isValid(aggFilter.mangaId)) {
      aggFilter.mangaId = new mongoose.Types.ObjectId(aggFilter.mangaId);
    }

    const aggregated = await Comment.aggregate([
      { $match: aggFilter },
      { $addFields: { likesCount: { $size: { $ifNull: ['$likes', []] } } } },
      { $sort: { likesCount: -1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limitNum }
    ]);

    return Comment.populate(aggregated, { path: 'userId', select: 'username avatar' });
  }

  const sortOption = sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
  return Comment.find(matchFilter)
    .populate('userId', 'username avatar')
    .sort(sortOption)
    .skip(skip)
    .limit(limitNum);
};

// @desc    Get comments for anime
// @route   GET /api/comments/anime/:animeId
// @access  Public
const getAnimeComments = async (req, res, next) => {
  try {
    const { animeId } = req.params;
    const { sort = 'recent', episode } = req.query;
    const { pageNum, limitNum, skip } = parsePagination(req.query);

    const matchFilter = { animeId, parentId: null };
    if (episode !== undefined && episode !== '') {
      const epNum = parseInt(episode, 10);
      if (Number.isInteger(epNum) && epNum >= 1) {
        matchFilter.episode = epNum;
      }
    }
    const totalComments = await Comment.countDocuments(matchFilter);
    const comments = await fetchTopLevelComments(matchFilter, sort, skip, limitNum);

    // Get replies for each comment
    const commentsWithReplies = await Promise.all(
      comments.map(async (comment) => {
        const commentObj = typeof comment.toObject === 'function' ? comment.toObject() : { ...comment };
        
        // Get replies
        const replies = await Comment.find({ parentId: commentObj._id })
          .populate('userId', 'username avatar')
          .sort({ createdAt: 1 });

        commentObj.replies = replies.map(reply => {
          const replyObj = reply.toObject();
          if (req.user) {
            replyObj.isLikedByCurrentUser = reply.likes.some(
              userId => userId.toString() === req.user._id.toString()
            );
          }
          return replyObj;
        });

        // Add isLikedByCurrentUser for comment
        if (req.user) {
          commentObj.isLikedByCurrentUser = (commentObj.likes || []).some(
            userId => userId.toString() === req.user._id.toString()
          );
        }

        return commentObj;
      })
    );

    res.json({
      success: true,
      data: commentsWithReplies,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(totalComments / limitNum) || 1,
        totalResults: totalComments,
        hasNextPage: pageNum * limitNum < totalComments
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get comments for manga
// @route   GET /api/comments/manga/:mangaId
// @access  Public
const getMangaComments = async (req, res, next) => {
  try {
    const { mangaId } = req.params;
    const { sort = 'recent' } = req.query;
    const { pageNum, limitNum, skip } = parsePagination(req.query);

    const matchFilter = { mangaId, parentId: null };
    const totalComments = await Comment.countDocuments(matchFilter);
    const comments = await fetchTopLevelComments(matchFilter, sort, skip, limitNum);

    const commentsWithReplies = await Promise.all(
      comments.map(async (comment) => {
        const commentObj = typeof comment.toObject === 'function' ? comment.toObject() : { ...comment };
        
        const replies = await Comment.find({ parentId: commentObj._id })
          .populate('userId', 'username avatar')
          .sort({ createdAt: 1 });

        commentObj.replies = replies.map(reply => {
          const replyObj = reply.toObject();
          if (req.user) {
            replyObj.isLikedByCurrentUser = reply.likes.some(
              userId => userId.toString() === req.user._id.toString()
            );
          }
          return replyObj;
        });

        if (req.user) {
          commentObj.isLikedByCurrentUser = (commentObj.likes || []).some(
            userId => userId.toString() === req.user._id.toString()
          );
        }

        return commentObj;
      })
    );

    res.json({
      success: true,
      data: commentsWithReplies,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(totalComments / limitNum) || 1,
        totalResults: totalComments,
        hasNextPage: pageNum * limitNum < totalComments
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a comment
// @route   POST /api/comments
// @access  Private
const createComment = async (req, res, next) => {
  try {
    const { animeId, mangaId, text, parentId, episode } = req.body;
    const parsedEpisode =
      episode !== undefined && episode !== null && episode !== ''
        ? parseInt(episode, 10)
        : null;
    const validEpisode =
      Number.isInteger(parsedEpisode) && parsedEpisode >= 1 ? parsedEpisode : null;

    if (parentId) {
      const parentComment = await Comment.findById(parentId);
      if (!parentComment) {
        return res.status(404).json({
          success: false,
          message: 'Parent comment not found'
        });
      }

      const matchesAnime = animeId && parentComment.animeId && parentComment.animeId.toString() === animeId.toString();
      const matchesManga = mangaId && parentComment.mangaId && parentComment.mangaId.toString() === mangaId.toString();
      if (!matchesAnime && !matchesManga) {
        return res.status(400).json({
          success: false,
          message: 'Parent comment does not belong to the same media'
        });
      }
    }

    const comment = await Comment.create({
      userId: req.user._id,
      animeId,
      mangaId,
      episode: animeId ? validEpisode : null,
      text,
      parentId: parentId || null
    });

    const populated = await Comment.findById(comment._id).populate('userId', 'username avatar');

    res.status(201).json({
      success: true,
      message: 'Comment posted successfully',
      data: populated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a comment
// @route   PUT /api/comments/:id
// @access  Private
const updateComment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { text } = req.body;

    const comment = await Comment.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found or you are not the author'
      });
    }

    comment.text = text;
    await comment.save();

    const populated = await Comment.findById(comment._id).populate('userId', 'username avatar');

    res.json({
      success: true,
      message: 'Comment updated successfully',
      data: populated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a comment
// @route   DELETE /api/comments/:id
// @access  Private
const deleteComment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const comment = await Comment.findOne({
      _id: id,
      userId: req.user._id
    });

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found or you are not the author'
      });
    }

    // Delete all replies to this comment
    await Comment.deleteMany({ parentId: id });

    // Delete the comment itself
    await comment.deleteOne();

    res.json({
      success: true,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Like/unlike a comment
// @route   POST /api/comments/:id/like
// @access  Private
const likeComment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    // Atomic unlike if user already liked
    let comment = await Comment.findOneAndUpdate(
      { _id: id, likes: userId },
      { $pull: { likes: userId } },
      { new: true }
    );

    let wasLiked = true;
    if (!comment) {
      // Atomic like (prevents duplicate entries on concurrent requests)
      comment = await Comment.findOneAndUpdate(
        { _id: id },
        { $addToSet: { likes: userId } },
        { new: true }
      );
      wasLiked = false;
    }

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found'
      });
    }

    res.json({
      success: true,
      message: wasLiked ? 'Comment unliked' : 'Comment liked',
      likesCount: comment.likes.length
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnimeComments,
  getMangaComments,
  createComment,
  updateComment,
  deleteComment,
  likeComment
};
