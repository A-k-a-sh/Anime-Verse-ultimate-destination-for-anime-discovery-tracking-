const mongoose = require('mongoose');

const streamProviderMappingSchema = new mongoose.Schema(
  {
    malId: {
      type: Number,
      required: true,
      index: true
    },
    provider: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: ['matched', 'not_found'],
      default: 'matched'
    },
    slug: {
      type: String,
      default: null
    },
    seriesUrl: {
      type: String,
      default: null
    },
    // Episode number (as string) -> provider episode ID (e.g. DooPlay data-post ID)
    episodes: {
      type: Map,
      of: String,
      default: {}
    },
    confidence: {
      type: Number,
      default: 0
    },
    // Used only for negative ('not_found') cache expiry
    negativeExpiresAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

streamProviderMappingSchema.index({ malId: 1, provider: 1 }, { unique: true });

module.exports = mongoose.model('StreamProviderMapping', streamProviderMappingSchema);
