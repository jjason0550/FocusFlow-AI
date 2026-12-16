
const express = require('express')
const mongoose = require('mongoose')
const router = express.Router()
const Course = require('../models/Course')
const authMiddleware = require('../middleware/authMiddleware')
const path = require('path')
const multer = require('multer')
const os = require('os')
const fs = require('fs/promises')
const { spawn } = require('child_process')
const { randomUUID } = require('crypto')

// ========================================
// Course CRUD
// ========================================

router.get('/', authMiddleware, async (req, res) => {
  try {
    const courses = await Course.find({
      userId: req.user.userId
    }).sort({ createdAt: -1 })

    res.json({
      success: true,
      count: courses.length,
      data: courses
    })
  } catch (error) {
    console.error('Get courses error:', error.message)
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve courses'
    })
  }
})

router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, description, teacher, videoUrl } = req.body

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Course title is required'
      })
    }

    const course = await Course.create({
      userId: req.user.userId,
      title: title.trim(),
      description,
      teacher,
      videoUrl
    })

    res.status(201).json({
      success: true,
      message: 'Course created successfully',
      data: course
    })
  } catch (error) {
    console.error('Create course error:', error.message)
    res.status(500).json({
      success: false,
      message: 'Failed to create course'
    })
  }
})

router.put('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID'
      })
    }

    const { title, description, teacher, videoUrl } = req.body

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Course title is required'
      })
    }

    const course = await Course.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user.userId
      },
      {
        title: title.trim(),
        description,
        teacher,
        videoUrl
      },
      {
        new: true,
        runValidators: true
      }
    )

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found or access denied'
      })
    }

    res.json({
      success: true,
      message: 'Course updated successfully',
      data: course
    })
  } catch (error) {
    console.error('Update course error:', error.message)
    res.status(400).json({
      success: false,
      message: 'Failed to update course'
    })
  }
})

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID'
      })
    }

    const course = await Course.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.userId
    })

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found or access denied'
      })
    }

    res.json({
      success: true,
      message: 'Course deleted successfully'
    })
  } catch (error) {
    console.error('Delete course error:', error.message)
    res.status(400).json({
      success: false,
      message: 'Failed to delete course'
    })
  }
})

// ========================================
// YouTube helpers
// ========================================

function extractYouTubeVideoId(input) {
  if (typeof input !== 'string') return null

  let parsed

  try {
    parsed = new URL(input.trim())
  } catch {
    return null
  }

  if (parsed.username || parsed.password) return null

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return null
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  let videoId = ''

  if (host === 'youtu.be') {
    videoId = parsed.pathname.split('/').filter(Boolean)[0] || ''
  } else if (
    ['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)
  ) {
    if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || ''
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean)

      if (['shorts', 'embed', 'live'].includes(parts[0])) {
        videoId = parts[1] || ''
      }
    }
  } else {
    return null
  }

  return /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null
}

function parseYouTubeDuration(duration) {
  if (typeof duration !== 'string') return 0

  const match = duration.match(
    /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/
  )

  if (!match) return 0

  return (
    Number(match[1] || 0) * 3600 +
    Number(match[2] || 0) * 60 +
    Number(match[3] || 0)
  )
}

// Retrieve public metadata from YouTube Data API.
async function fetchYouTubeMetadata(videoId) {
  const apiKey = process.env.YOUTUBE_API_KEY

  if (!apiKey) {
    const error = new Error('YouTube API key is not configured')
    error.statusCode = 503
    throw error
  }

  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    id: videoId,
    key: apiKey
  })

  const response = await fetch(
    'https://www.googleapis.com/youtube/v3/videos?' + params.toString(),
    {
      signal: AbortSignal.timeout(15000)
    }
  )

  const payload = await response.json()

  if (!response.ok) {
    const reason = payload?.error?.errors?.[0]?.reason || 'unknown'

    console.error('YouTube API error:', response.status, reason)

    const error = new Error(
      'YouTube API request failed. Check API key and quota.'
    )
    error.statusCode = 503
    throw error
  }

  const item = payload.items?.[0]

  if (!item) {
    const error = new Error('Video not found, private, or unavailable')
    error.statusCode = 404
    throw error
  }

  const snippet = item.snippet || {}
  const details = item.contentDetails || {}
  const thumbnails = snippet.thumbnails || {}

  const thumbnail =
    thumbnails.maxres ||
    thumbnails.standard ||
    thumbnails.high ||
    thumbnails.medium ||
    thumbnails.default

  return {
    videoId,
    videoUrl: 'https://www.youtube.com/watch?v=' + videoId,
    title: snippet.title || '',
    channelTitle: snippet.channelTitle || '',
    thumbnailUrl: thumbnail?.url || '',
    durationSeconds: parseYouTubeDuration(details.duration),
    publishedAt: snippet.publishedAt
      ? new Date(snippet.publishedAt)
      : null,
    description: snippet.description || '',
    addedAt: new Date()
  }
}

// ========================================
// Add a video to a course
// POST /api/courses/:id/videos
// ========================================

router.post('/:id/videos', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID'
      })
    }

    const course = await Course.findOne({
      _id: req.params.id,
      userId: req.user.userId
    })

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found or access denied'
      })
    }

    const videoId = extractYouTubeVideoId(req.body.videoUrl)

    if (!videoId) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid public YouTube URL'
      })
    }

    const existingVideo = (course.videos || []).find(
      video => video.videoId === videoId
    )

    if (existingVideo) {
      return res.status(409).json({
        success: false,
        message: 'This video has already been added to the course',
        data: existingVideo
      })
    }

    const metadata = await fetchYouTubeMetadata(videoId)

    course.videos.push(metadata)

    await course.save()

    return res.status(201).json({
      success: true,
      message: 'Video added to course successfully',
      data: {
        courseId: course._id,
        video: metadata
      }
    })
  } catch (error) {
    console.error('Add course video error:', error.message)

    return res.status(error.statusCode || (
      error.name === 'TimeoutError' ? 504 : 500
    )).json({
      success: false,
      message: error.message || 'Failed to add course video'
    })
  }
})

// ========================================
// Legacy single-video API
// POST /api/courses/:id/youtube
// Keep old frontend compatibility.
// ========================================

router.post('/:id/youtube', authMiddleware, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID'
      })
    }

    const course = await Course.findOne({
      _id: req.params.id,
      userId: req.user.userId
    })

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found or access denied'
      })
    }

    const videoId = extractYouTubeVideoId(req.body.videoUrl)

    if (!videoId) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid public YouTube URL'
      })
    }

    const metadata = await fetchYouTubeMetadata(videoId)

    // Preserve legacy single-video fields.
    course.videoUrl = metadata.videoUrl
    course.youtubeVideoId = videoId
    course.youtubeTitle = metadata.title
    course.youtubeChannelTitle = metadata.channelTitle
    course.youtubeThumbnailUrl = metadata.thumbnailUrl
    course.youtubeDurationSeconds = metadata.durationSeconds
    course.youtubePublishedAt = metadata.publishedAt
    course.youtubeDescription = metadata.description

    // Also keep the video in the new multi-video array.
    const existingIndex = (course.videos || []).findIndex(
      video => video.videoId === videoId
    )

    if (existingIndex >= 0) {
      course.videos[existingIndex] = metadata
    } else {
      course.videos.push(metadata)
    }

    await course.save()

    return res.json({
      success: true,
      message: 'YouTube video information saved to course',
      data: {
        courseId: course._id,
        videoId,
        videoUrl: metadata.videoUrl,
        title: metadata.title,
        channelTitle: metadata.channelTitle,
        thumbnailUrl: metadata.thumbnailUrl,
        durationSeconds: metadata.durationSeconds,
        publishedAt: metadata.publishedAt
      }
    })
  } catch (error) {
    console.error('YouTube metadata error:', error.message)

    return res.status(error.statusCode || (
      error.name === 'TimeoutError' ? 504 : 500
    )).json({
      success: false,
      message: error.message || 'Failed to process YouTube video URL'
    })
  }
})

// ========================================
// Authorized caption upload configuration
// ========================================

const CAPTION_PROJECT_ROOT = path.resolve(__dirname, '../..')

const CAPTION_COURSES_ROOT = path.resolve(
  CAPTION_PROJECT_ROOT,
  'STT_Whisper',
  'output',
  'courses'
)

const CAPTION_PYTHON = process.env.PYTHON_EXECUTABLE ||
  path.join(
    CAPTION_PROJECT_ROOT,
    '.venv',
    process.platform === 'win32'
      ? 'Scripts/python.exe'
      : 'bin/python'
  )

const VIDEO_NOTES_INDEX_SCRIPT = path.join(
  CAPTION_PROJECT_ROOT,
  'STT_Whisper',
  'index_video_notes.py'
)
const CAPTION_IMPORT_SCRIPT = path.join(
  CAPTION_PROJECT_ROOT,
  'STT_Whisper',
  'import_youtube_captions.py'
)

const captionUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
    fields: 5
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase()

    if (!['.srt', '.vtt', '.txt'].includes(extension)) {
      return callback(
        new Error('Only SRT, VTT and TXT caption files are supported.')
      )
    }

    callback(null, true)
  }
}).single('caption')

async function verifyCaptionCourseOwnership(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid course ID'
      })
    }

    const course = await Course.findOne({
      _id: req.params.id,
      userId: req.user.userId
    }).select(
      '_id videoUrl youtubeVideoId youtubeTitle youtubeChannelTitle videos knowledgeSources captionLanguage captionImportedAt captionChunkCount knowledgeBaseReady'
    )

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found or access denied'
      })
    }

    req.captionCourse = course
    next()
  } catch (error) {
    next(error)
  }
}

function handleCaptionUpload(req, res, next) {
  captionUpload(req, res, error => {
    if (error) {
      return res.status(400).json({
        success: false,
        message: error.code === 'LIMIT_FILE_SIZE'
          ? 'Caption file exceeds the 10 MB limit'
          : error.message
      })
    }

    next()
  })
}

function runCaptionImporter(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      CAPTION_PYTHON,
      [CAPTION_IMPORT_SCRIPT].concat(args),
      {
        cwd: CAPTION_PROJECT_ROOT,
        windowsHide: true,
        env: Object.assign({}, process.env, {
          PYTHONUNBUFFERED: '1'
        })
      }
    )

    let stdout = ''
    let stderr = ''
    let timedOut = false

    const timeout = setTimeout(() => {
      timedOut = true
      child.kill()
    }, 15 * 60 * 1000)

    child.stdout.on('data', data => {
      stdout = (stdout + data.toString()).slice(-30000)
    })

    child.stderr.on('data', data => {
      stderr = (stderr + data.toString()).slice(-10000)
    })

    child.on('error', error => {
      clearTimeout(timeout)
      reject(error)
    })

    child.on('close', code => {
      clearTimeout(timeout)

      if (timedOut) {
        return reject(new Error('Caption processing timed out'))
      }

      if (code !== 0) {
        return reject(new Error(
          (stderr || stdout || ('Python exited with code ' + code)).slice(-4000)
        ))
      }

      resolve({ stdout, stderr })
    })
  })
}

async function captionFileExists(filePath) {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

// ========================================
// Course knowledge-base listing
// GET /api/courses/:id/knowledge-base
// ========================================

router.get(
  '/:id/knowledge-base',
  authMiddleware,
  verifyCaptionCourseOwnership,
  async (req, res) => {
    try {
      const courseId = req.params.id.toLowerCase()
      const rootDir = path.resolve(CAPTION_COURSES_ROOT)
      const courseDir = path.resolve(rootDir, courseId)

      if (path.dirname(courseDir) !== rootDir) {
        return res.status(400).json({
          success: false,
          message: 'Invalid course directory'
        })
      }

      let fileNames = []

      try {
        fileNames = await fs.readdir(courseDir)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }

      const videoIds = new Set()

      for (const fileName of fileNames) {
        const match = /^youtube_([A-Za-z0-9_-]{11})_(segments|embeddings_local)\.json$/.exec(fileName)

        if (match) {
          videoIds.add(match[1])
        }
      }

      const storedSources = Array.isArray(req.captionCourse.knowledgeSources)
        ? req.captionCourse.knowledgeSources
        : []

      for (const source of storedSources) {
        if (/^[A-Za-z0-9_-]{11}$/.test(source.videoId || '')) {
          videoIds.add(source.videoId)
        }
      }

      if (
        req.captionCourse.youtubeVideoId &&
        req.captionCourse.knowledgeBaseReady
      ) {
        videoIds.add(req.captionCourse.youtubeVideoId)
      }

      const entries = []

      for (const videoId of videoIds) {
        const segmentsFile = 'youtube_' + videoId + '_segments.json'
        const embeddingFile = 'youtube_' + videoId + '_embeddings_local.json'

        const segmentsPath = path.join(courseDir, segmentsFile)
        const embeddingPath = path.join(courseDir, embeddingFile)

        const segmentsExists = await captionFileExists(segmentsPath)
        const embeddingExists = await captionFileExists(embeddingPath)

        const stored = storedSources.find(
          item => item.videoId === videoId
        ) || {}

        const video = (req.captionCourse.videos || []).find(
          item => item.videoId === videoId
        )

        const isLegacyVideo =
          req.captionCourse.youtubeVideoId === videoId

        let segmentData = null
        let segmentStat = null
        let embeddingStat = null
        let manifestError = false

        if (segmentsExists) {
          try {
            segmentStat = await fs.stat(segmentsPath)

            if (segmentStat.size > 20 * 1024 * 1024) {
              throw new Error('Segment manifest too large')
            }

            segmentData = JSON.parse(
              await fs.readFile(segmentsPath, 'utf8')
            )
          } catch (error) {
            manifestError = true
            console.error(
              'Knowledge-base manifest error:',
              courseId,
              videoId,
              error.message
            )
          }
        }

        if (embeddingExists) {
          embeddingStat = await fs.stat(embeddingPath)
        }

        const importedAt =
          stored.importedAt ||
          segmentStat?.mtime ||
          embeddingStat?.mtime ||
          null

        const ready =
          segmentsExists &&
          embeddingExists &&
          !manifestError

        entries.push({
          videoId,
          videoUrl:
            stored.videoUrl ||
            video?.videoUrl ||
            'https://www.youtube.com/watch?v=' + videoId,

          title:
            stored.title ||
            video?.title ||
            (isLegacyVideo ? req.captionCourse.youtubeTitle : '') ||
            '',

          channelTitle:
            stored.channelTitle ||
            video?.channelTitle ||
            (isLegacyVideo ? req.captionCourse.youtubeChannelTitle : '') ||
            '',

          language:
            stored.language ||
            segmentData?.language ||
            (isLegacyVideo ? req.captionCourse.captionLanguage : '') ||
            '',

          importedAt,

          chunkCount: Number(
            stored.chunkCount ||
            segmentData?.total_chunks ||
            segmentData?.chunks?.length ||
            0
          ),

          status: ready
            ? 'ready'
            : manifestError
              ? 'invalid'
              : 'incomplete',

          files: {
            segments: {
              name: segmentsFile,
              exists: segmentsExists
            },
            embeddings: {
              name: embeddingFile,
              exists: embeddingExists
            }
          }
        })
      }

      entries.sort((a, b) => {
        return new Date(b.importedAt || 0) -
          new Date(a.importedAt || 0)
      })

      return res.json({
        success: true,
        courseId,
        count: entries.length,
        knowledgeBaseReady: entries.some(
          item => item.status === 'ready'
        ),
        data: entries
      })
    } catch (error) {
      console.error('Knowledge-base listing error:', error.message)

      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve course knowledge-base information'
      })
    }
  }
)

// ========================================
// Import captions for an individual video
// POST /api/courses/:id/captions
// ========================================

router.post(
  '/:id/captions',
  authMiddleware,
  verifyCaptionCourseOwnership,
  handleCaptionUpload,
  async (req, res) => {
    let temporaryFile = null
    let generatedSegmentPath = null
    let generatedEmbeddingPath = null

    try {
      if (!req.file || !req.file.buffer || !req.file.buffer.length) {
        return res.status(400).json({
          success: false,
          message: 'Please upload a caption file using the caption field'
        })
      }

      if (req.body.rightsConfirmed !== 'true') {
        return res.status(400).json({
          success: false,
          message: 'Please confirm you have permission to use this caption file'
        })
      }

      const videoId = String(req.body.videoId || '').trim()

      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid YouTube video ID'
        })
      }

      const video = (req.captionCourse.videos || []).find(
        item => item.videoId === videoId
      )

      const legacyVideoId =
        req.captionCourse.youtubeVideoId ||
        extractYouTubeVideoId(req.captionCourse.videoUrl)

      const isLinkedVideo =
        Boolean(video) || legacyVideoId === videoId

      if (!isLinkedVideo) {
        return res.status(409).json({
          success: false,
          message: 'The caption video ID does not match a video in this course'
        })
      }

      const language = String(req.body.language || 'zh').trim()

      if (!/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/.test(language)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid caption language'
        })
      }

      const courseId = req.params.id.toLowerCase()
      const outputDir = path.resolve(CAPTION_COURSES_ROOT, courseId)

      if (path.dirname(outputDir) !== CAPTION_COURSES_ROOT) {
        return res.status(400).json({
          success: false,
          message: 'Invalid course output directory'
        })
      }

      generatedSegmentPath = path.join(
        outputDir,
        'youtube_' + videoId + '_segments.json'
      )

      generatedEmbeddingPath = path.join(
        outputDir,
        'youtube_' + videoId + '_embeddings_local.json'
      )

      if (
        await captionFileExists(generatedSegmentPath) ||
        await captionFileExists(generatedEmbeddingPath)
      ) {
        return res.status(409).json({
          success: false,
          message: 'This video knowledge base already exists'
        })
      }

      await fs.access(CAPTION_PYTHON)
      await fs.access(CAPTION_IMPORT_SCRIPT)
      await fs.mkdir(outputDir, { recursive: true })

      const extension = path.extname(req.file.originalname).toLowerCase()

      temporaryFile = path.join(
        os.tmpdir(),
        'focusflow-' + randomUUID() + extension
      )

      await fs.writeFile(
        temporaryFile,
        req.file.buffer,
        { flag: 'wx' }
      )

      console.log('Starting caption import:', courseId, videoId)

      const importerResult = await runCaptionImporter([
        temporaryFile,
        '--course-id',
        courseId,
        '--video-id',
        videoId,
        '--language',
        language
      ])

      if (
        !(await captionFileExists(generatedSegmentPath)) ||
        !(await captionFileExists(generatedEmbeddingPath))
      ) {
        throw new Error('Expected knowledge-base files were not created')
      }

      const segmentData = JSON.parse(
        await fs.readFile(generatedSegmentPath, 'utf8')
      )

      const importedAt = new Date()

      const updatedCourse = await Course.findOneAndUpdate(
        {
          _id: courseId,
          userId: req.user.userId
        },
        {
          $set: {
            captionLanguage: language,
            captionImportedAt: importedAt,
            captionChunkCount: segmentData.total_chunks || 0,
            knowledgeBaseReady: true
          },
          $push: {
            knowledgeSources: {
              videoId,
              videoUrl:
                video?.videoUrl ||
                'https://www.youtube.com/watch?v=' + videoId,
              title:
                video?.title ||
                (legacyVideoId === videoId
                  ? req.captionCourse.youtubeTitle || ''
                  : ''),
              channelTitle:
                video?.channelTitle ||
                (legacyVideoId === videoId
                  ? req.captionCourse.youtubeChannelTitle || ''
                  : ''),
              language,
              importedAt,
              chunkCount: segmentData.total_chunks || 0,
              segmentsFile: path.basename(generatedSegmentPath),
              embeddingFile: path.basename(generatedEmbeddingPath)
            }
          }
        },
        {
          new: true,
          runValidators: true
        }
      ).select(
        '_id captionLanguage captionImportedAt captionChunkCount knowledgeBaseReady knowledgeSources'
      )

      if (!updatedCourse) {
        throw new Error('Course ownership changed during import')
      }

      return res.json({
        success: true,
        message: 'Caption import and knowledge-base creation completed',
        data: {
          courseId,
          videoId,
          language,
          chunkCount: segmentData.total_chunks || 0,
          captionFile: req.file.originalname,
          embeddingFile: path.basename(generatedEmbeddingPath),
          course: updatedCourse,
          processingLog: importerResult.stdout.slice(-5000)
        }
      })
    } catch (error) {
      console.error('Caption import error:', error.message)

      if (generatedSegmentPath) {
        await fs.unlink(generatedSegmentPath).catch(() => {})
      }

      if (generatedEmbeddingPath) {
        await fs.unlink(generatedEmbeddingPath).catch(() => {})
      }

      return res.status(500).json({
        success: false,
        message: 'Caption import failed',
        detail: error.message.slice(0, 1000)
      })
    } finally {
      if (temporaryFile) {
        await fs.unlink(temporaryFile).catch(() => {})
      }
    }
  }
)

// ========================================
// Save and index notes for an individual video
// PUT /api/courses/:id/videos/:videoId/notes
// ========================================

router.put(
  '/:id/videos/:videoId/notes',
  authMiddleware,
  async (req, res) => {
    let temporaryInput = null

    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid course ID'
        })
      }

      const videoId = String(req.params.videoId || '').trim()

      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid YouTube video ID'
        })
      }

      const content = req.body?.content

      if (typeof content !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Note content must be text'
        })
      }

      if (content.length > 30000) {
        return res.status(400).json({
          success: false,
          message: 'Video notes cannot exceed 30000 characters'
        })
      }

      const course = await Course.findOne({
        _id: req.params.id,
        userId: req.user.userId
      })

      if (!course) {
        return res.status(404).json({
          success: false,
          message: 'Course not found or access denied'
        })
      }

      const video = (course.videos || []).find(
        item => item.videoId === videoId
      )

      const legacyVideoId =
        course.youtubeVideoId ||
        extractYouTubeVideoId(course.videoUrl)

      const isLinkedVideo =
        Boolean(video) || legacyVideoId === videoId

      if (!isLinkedVideo) {
        return res.status(404).json({
          success: false,
          message: 'This video does not belong to the course'
        })
      }

      if (!Array.isArray(course.videoNotes)) {
        course.videoNotes = []
      }

      const existingNote = course.videoNotes.find(
        item => item.videoId === videoId
      )

      const now = new Date()

      if (existingNote) {
        existingNote.content = content
        existingNote.updatedAt = now
      } else {
        course.videoNotes.push({
          videoId,
          content,
          createdAt: now,
          updatedAt: now
        })
      }

      await course.save()

      // Rebuild one course-wide note index so deleted or edited
      // notes do not leave stale text in the AI knowledge base.
      const notesForIndex = (course.videoNotes || [])
        .map(note => {
          const noteVideoId = note.videoId

          const noteVideo = (course.videos || []).find(
            item => item.videoId === noteVideoId
          )

          const isLegacyNote = legacyVideoId === noteVideoId

          return {
            videoId: noteVideoId,
            videoTitle:
              noteVideo?.title ||
              (isLegacyNote ? course.youtubeTitle : '') ||
              'YouTube video',
            content: note.content || '',
            updatedAt: note.updatedAt || now
          }
        })
        .filter(note => note.content.trim())

      const courseId = course._id.toString().toLowerCase()
      const outputRoot = path.resolve(CAPTION_COURSES_ROOT)
      const outputDir = path.resolve(outputRoot, courseId)

      if (path.dirname(outputDir) !== outputRoot) {
        return res.status(400).json({
          success: false,
          message: 'Invalid course output directory'
        })
      }

      await fs.access(CAPTION_PYTHON)
      await fs.access(VIDEO_NOTES_INDEX_SCRIPT)
      await fs.mkdir(outputDir, { recursive: true })

      temporaryInput = path.join(
        os.tmpdir(),
        'focusflow-video-notes-' + randomUUID() + '.json'
      )

      await fs.writeFile(
        temporaryInput,
        JSON.stringify({
          courseId,
          notes: notesForIndex
        }),
        {
          encoding: 'utf8',
          flag: 'wx'
        }
      )

      const indexResult = await new Promise((resolve, reject) => {
        const child = spawn(
          CAPTION_PYTHON,
          [
            VIDEO_NOTES_INDEX_SCRIPT,
            temporaryInput,
            '--output-dir',
            outputDir
          ],
          {
            cwd: CAPTION_PROJECT_ROOT,
            windowsHide: true,
            env: Object.assign({}, process.env, {
              PYTHONUNBUFFERED: '1'
            })
          }
        )

        let stdout = ''
        let stderr = ''
        let timedOut = false
        let settled = false

        const timeout = setTimeout(() => {
          timedOut = true
          child.kill()
        }, 15 * 60 * 1000)

        child.stdout.on('data', data => {
          stdout = (stdout + data.toString()).slice(-20000)
        })

        child.stderr.on('data', data => {
          stderr = (stderr + data.toString()).slice(-10000)
        })

        child.on('error', error => {
          if (settled) return
          settled = true
          clearTimeout(timeout)
          reject(error)
        })

        child.on('close', code => {
          if (settled) return
          settled = true
          clearTimeout(timeout)

          if (timedOut) {
            return reject(
              new Error('Video note indexing timed out')
            )
          }

          if (code !== 0) {
            return reject(
              new Error(
                (stderr || stdout || 'Python indexing failed').slice(-3000)
              )
            )
          }

          resolve({ stdout, stderr })
        })
      })

      let chunkCount = 0

      try {
        const segmentData = JSON.parse(
          await fs.readFile(
            path.join(outputDir, 'video_notes_segments.json'),
            'utf8'
          )
        )

        chunkCount = Number(segmentData.total_chunks) || 0
      } catch (error) {
        if (notesForIndex.length > 0) {
          throw new Error(
            'Indexing completed but the note index file could not be verified: ' +
            error.message
          )
        }
      }

      return res.json({
        success: true,
        message: 'Video note saved and indexed successfully',
        data: {
          courseId,
          videoId,
          content,
          noteCount: notesForIndex.length,
          chunkCount,
          indexFile: 'video_notes_embeddings_local.json',
          processingLog: indexResult.stdout.slice(-3000)
        }
      })
    } catch (error) {
      console.error('Video note save/index error:', error.message)

      return res.status(502).json({
        success: false,
        saved: true,
        message: 'The note may have been saved, but AI indexing failed.',
        detail: error.message.slice(0, 1000)
      })
    } finally {
      if (temporaryInput) {
        await fs.unlink(temporaryInput).catch(() => {})
      }
    }
  }
)
module.exports = router
