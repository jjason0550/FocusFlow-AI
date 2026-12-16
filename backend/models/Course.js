
const mongoose = require('mongoose')

const courseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  title: {
    type: String,
    required: true,
    trim: true
  },

  description: {
    type: String,
    default: ''
  },

  teacher: {
    type: String,
    default: ''
  },

  // 舊版單影片欄位，保留相容性
  videoUrl: {
    type: String,
    default: ''
  },

  youtubeVideoId: {
    type: String,
    default: ''
  },

  youtubeTitle: {
    type: String,
    default: ''
  },

  youtubeChannelTitle: {
    type: String,
    default: ''
  },

  youtubeThumbnailUrl: {
    type: String,
    default: ''
  },

  youtubeDurationSeconds: {
    type: Number,
    default: 0
  },

  youtubePublishedAt: {
    type: Date,
    default: null
  },

  youtubeDescription: {
    type: String,
    default: ''
  },

  // 多影片資料
  videos: {
    type: [{
      videoId: {
        type: String,
        required: true
      },
      videoUrl: {
        type: String,
        default: ''
      },
      title: {
        type: String,
        default: ''
      },
      channelTitle: {
        type: String,
        default: ''
      },
      thumbnailUrl: {
        type: String,
        default: ''
      },
      durationSeconds: {
        type: Number,
        default: 0
      },
      publishedAt: {
        type: Date,
        default: null
      },
      description: {
        type: String,
        default: ''
      },
      addedAt: {
        type: Date,
        default: Date.now
      }
    }],
    default: []
  },

  // 每支影片獨立的學習筆記
  videoNotes: {
    type: [{
      videoId: {
        type: String,
        required: true,
        trim: true
      },
      content: {
        type: String,
        default: '',
        maxlength: 30000
      },
      createdAt: {
        type: Date,
        default: Date.now
      },
      updatedAt: {
        type: Date,
        default: Date.now
      }
    }],
    default: []
  },

  // 舊版字幕資訊，保留相容性
  captionLanguage: {
    type: String,
    default: ''
  },

  captionImportedAt: {
    type: Date,
    default: null
  },

  captionChunkCount: {
    type: Number,
    default: 0
  },

  knowledgeBaseReady: {
    type: Boolean,
    default: false
  },

  // 課程內的字幕知識來源
  knowledgeSources: {
    type: [{
      videoId: {
        type: String,
        required: true
      },
      videoUrl: {
        type: String,
        default: ''
      },
      title: {
        type: String,
        default: ''
      },
      channelTitle: {
        type: String,
        default: ''
      },
      language: {
        type: String,
        default: 'zh'
      },
      importedAt: {
        type: Date,
        default: Date.now
      },
      chunkCount: {
        type: Number,
        default: 0
      },
      segmentsFile: {
        type: String,
        required: true
      },
      embeddingFile: {
        type: String,
        required: true
      }
    }],
    default: []
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
})

module.exports = mongoose.model('Course', courseSchema)
