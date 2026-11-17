const mongoose = require('mongoose');

const animeStreamCacheSchema = new mongoose.Schema({
  malId: {
    type: Number,
    required: true,
    index: true
  },
  episode: {
    type: Number,
    required: true,
    index: true
  },
  track: {
    type: String,
    enum: ['sub', 'dub'],
    default: 'sub'
  },
  provider: {
    type: String,
    required: true
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 14400 // 4 hours in seconds (MongoDB TTL index auto-cleanup)
  }
}, {
  timestamps: true
});

// Compound unique index for lightning-fast cache hits
animeStreamCacheSchema.index({ malId: 1, episode: 1, track: 1 }, { unique: true });

module.exports = mongoose.model('AnimeStreamCache', animeStreamCacheSchema);
