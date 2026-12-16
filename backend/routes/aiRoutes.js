const express = require('express')
const mongoose = require('mongoose')
const authMiddleware = require('../middleware/authMiddleware')
const Course = require('../models/Course')

const router = express.Router()

// AI 課程問答：必須確認登入者擁有該課程
router.post('/ask', authMiddleware, async (req, res) => {
  try {
    const { course_id, question, top_k } = req.body

    // 檢查課程 ID 格式
    if (
      typeof course_id !== 'string' ||
      !/^[0-9a-fA-F]{24}$/.test(course_id) ||
      !mongoose.Types.ObjectId.isValid(course_id)
    ) {
      return res.status(400).json({
        success: false,
        message: '課程 ID 格式錯誤'
      })
    }

    // 檢查問題內容
    if (typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: '請輸入問題'
      })
    }

    if (question.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: '問題不可超過 500 個字'
      })
    }

    // 確認課程是否屬於目前登入者
    const course = await Course.findOne({
      _id: course_id,
      userId: req.user.userId
    }).select('_id')

    if (!course) {
      return res.status(404).json({
        success: false,
        message: '找不到課程或沒有操作權限'
      })
    }

    // 檢查搜尋段落數量
    const selectedTopK = top_k === undefined ? 3 : top_k

    if (
      !Number.isInteger(selectedTopK) ||
      selectedTopK < 1 ||
      selectedTopK > 10
    ) {
      return res.status(400).json({
        success: false,
        message: 'top_k 必須介於 1 到 10'
      })
    }

    // 通過課程所有權驗證後，才呼叫 Python AI
    const pythonApiUrl =
      process.env.PYTHON_AI_API_URL ||
      'http://127.0.0.1:8000/api/ask'

    const response = await fetch(pythonApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        course_id: course._id.toString(),
        question: question.trim(),
        top_k: selectedTopK
      }),
      signal: AbortSignal.timeout(600000)
    })

    const result = await response.json()

    if (!response.ok) {
      console.error(
        'Python AI API error:',
        response.status,
        result.detail || ''
      )

      return res.status(502).json({
        success: false,
        message: 'AI 課程資料讀取失敗，請確認課程知識庫是否已建立'
      })
    }

    return res.json({
      success: true,
      course_id: course._id.toString(),
      question: result.question,
      answer: result.answer,
      sources: result.sources
    })

  } catch (error) {
    console.error('AI route error:', error.message)

    if (
      error.name === 'TimeoutError' ||
      error.name === 'AbortError'
    ) {
      return res.status(504).json({
        success: false,
        message: 'AI 回答逾時，請稍後再試'
      })
    }

    return res.status(502).json({
      success: false,
      message: '無法連線 AI 問答服務'
    })
  }
})

module.exports = router