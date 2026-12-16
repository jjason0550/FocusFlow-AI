const express = require('express')
const mongoose = require('mongoose')
const LearningRecord = require('../models/LearningRecord')
const Course = require('../models/Course')
const authMiddleware = require('../middleware/authMiddleware')

const router = express.Router()

// 取得目前登入使用者自己的學習紀錄
router.get('/', authMiddleware, async (req, res) => {
  try {
    const records = await LearningRecord.find({
      userId: req.user.userId
    })
      .populate({
        path: 'courseId',
        select: 'title teacher',
        match: { userId: req.user.userId }
      })

    // 排除已不存在或不屬於目前使用者的課程
    const ownedRecords = records.filter(record => record.courseId)

    res.json({
      success: true,
      count: ownedRecords.length,
      data: ownedRecords
    })
  } catch (error) {
    console.error('Get learning records error:', error.message)

    res.status(500).json({
      success: false,
      message: '取得學習紀錄失敗'
    })
  }
})

// 新增或更新自己的課程學習進度
router.post('/:courseId', authMiddleware, async (req, res) => {
  try {
    const { courseId } = req.params
    const { watchedDuration, progress, completed } = req.body

    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({
        success: false,
        message: '課程 ID 格式錯誤'
      })
    }

    // 確認課程屬於目前登入使用者
    const course = await Course.findOne({
      _id: courseId,
      userId: req.user.userId
    })

    if (!course) {
      return res.status(404).json({
        success: false,
        message: '找不到課程或沒有操作權限'
      })
    }

    if (
      watchedDuration !== undefined &&
      (!Number.isFinite(watchedDuration) || watchedDuration < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: '觀看秒數必須是大於或等於 0 的數字'
      })
    }

    if (
      progress !== undefined &&
      (!Number.isFinite(progress) || progress < 0 || progress > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: '學習進度必須介於 0 到 100'
      })
    }

    const updateData = {
      lastWatchedAt: new Date()
    }

    if (watchedDuration !== undefined) {
      updateData.watchedDuration = watchedDuration
    }

    if (progress !== undefined) {
      updateData.progress = progress
    }

    if (completed !== undefined) {
      if (typeof completed !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: '完成狀態必須是 true 或 false'
        })
      }

      updateData.completed = completed
    } else if (progress === 100) {
      updateData.completed = true
    }

    const record = await LearningRecord.findOneAndUpdate(
      {
        userId: req.user.userId,
        courseId
      },
      {
        $set: updateData,
        $setOnInsert: {
          userId: req.user.userId,
          courseId
        }
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true
      }
    ).populate('courseId', 'title teacher')

    res.json({
      success: true,
      message: '學習進度更新成功',
      data: record
    })
  } catch (error) {
    console.error('Save learning progress error:', error.message)

    res.status(500).json({
      success: false,
      message: '更新學習進度失敗'
    })
  }
})

module.exports = router