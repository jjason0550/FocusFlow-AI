const express = require('express')
const router = express.Router()
const Course = require('../models/Course')
const authMiddleware = require('../middleware/authMiddleware')

// 取得所有課程（登入後才能查看）
router.get('/', authMiddleware, async (req, res) => {
  try {
    const courses = await Course.find().sort({ createdAt: -1 })

    res.json({
      success: true,
      count: courses.length,
      data: courses
    })
  } catch (error) {
    console.error('Get courses error:', error.message)
    res.status(500).json({
      success: false,
      message: '取得課程失敗'
    })
  }
})

// 新增課程
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, description, teacher, videoUrl } = req.body

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: '課程名稱不能空白'
      })
    }

    const course = await Course.create({
      title: title.trim(),
      description,
      teacher,
      videoUrl
    })

    res.status(201).json({
      success: true,
      message: '課程新增成功',
      data: course
    })
  } catch (error) {
    console.error('Create course error:', error.message)
    res.status(500).json({
      success: false,
      message: '新增課程失敗'
    })
  }
})

// 修改課程
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { title, description, teacher, videoUrl } = req.body

    const course = await Course.findByIdAndUpdate(
      req.params.id,
      {
        title,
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
        message: '找不到這門課程'
      })
    }

    res.json({
      success: true,
      message: '課程修改成功',
      data: course
    })
  } catch (error) {
    console.error('Update course error:', error.message)
    res.status(400).json({
      success: false,
      message: '修改課程失敗，請檢查資料'
    })
  }
})

// 刪除課程
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const course = await Course.findByIdAndDelete(req.params.id)

    if (!course) {
      return res.status(404).json({
        success: false,
        message: '找不到這門課程'
      })
    }

    res.json({
      success: true,
      message: '課程刪除成功'
    })
  } catch (error) {
    console.error('Delete course error:', error.message)
    res.status(400).json({
      success: false,
      message: '刪除課程失敗，請檢查課程 ID'
    })
  }
})

module.exports = router
