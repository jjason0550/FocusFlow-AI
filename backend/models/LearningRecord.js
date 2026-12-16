const mongoose = require('mongoose')

const learningRecordSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true
  },

  watchedDuration: {
    type: Number,
    default: 0
  },

  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },

  completed: {
    type: Boolean,
    default: false
  },

  lastWatchedAt: {
    type: Date,
    default: Date.now
  }
})

module.exports = mongoose.model('LearningRecord', learningRecordSchema)