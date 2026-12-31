const mongoose = require('mongoose');

const mediaExtrasCacheSchema = new mongoose.Schema({
  mediaType: {
    type: String,
    enum: ['anime', 'manga'],
    required: true,
    index: true
  },
  malId: {
    type: Number,
    required: true,
    index: true
  },
  characters: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  staff: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  pictures: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  reviews: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  recommendations: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  relations: {
    type: [mongoose.Schema.Types.Mixed],
    default: []
  },
  cacheVersion: {
    type: Number,
    default: 1
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

mediaExtrasCacheSchema.index({ mediaType: 1, malId: 1 }, { unique: true });

module.exports = mongoose.model('MediaExtrasCache', mediaExtrasCacheSchema);
