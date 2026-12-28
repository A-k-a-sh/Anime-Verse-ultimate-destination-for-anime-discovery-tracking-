const mongoose = require('mongoose');

const customListItemSchema = new mongoose.Schema({
  malId: {
    type: Number,
    required: [true, 'MAL ID is required']
  },
  isManga: {
    type: Boolean,
    default: false
  },
  title: {
    type: String,
    required: [true, 'Item title is required'],
    trim: true,
    maxlength: [250, 'Item title cannot exceed 250 characters']
  },
  imageUrl: {
    type: String,
    default: null,
    trim: true
  },
  note: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'Item note cannot exceed 500 characters']
  },
  order: {
    type: Number,
    default: 0
  }
}, { _id: false });

const customListSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    index: true
  },
  title: {
    type: String,
    required: [true, 'List title is required'],
    trim: true,
    maxlength: [100, 'List title cannot exceed 100 characters']
  },
  slug: {
    type: String,
    required: [true, 'List slug is required'],
    unique: true,
    lowercase: true,
    trim: true,
    index: true
  },
  description: {
    type: String,
    default: '',
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  isPublic: {
    type: Boolean,
    default: true
  },
  isRanked: {
    type: Boolean,
    default: false
  },
  items: {
    type: [customListItemSchema],
    default: [],
    validate: {
      validator: (arr) => arr.length <= 100,
      message: 'A custom list cannot exceed 100 items'
    }
  },
  likes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }]
}, { timestamps: true });

customListSchema.index({ isPublic: 1, createdAt: -1 });
customListSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('CustomList', customListSchema);
