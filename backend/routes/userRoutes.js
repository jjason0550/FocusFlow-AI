const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const router = express.Router()
const User = require('../models/User')
const authMiddleware = require('../middleware/authMiddleware')

// 使用者註冊
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: '請填寫姓名、Email 和密碼'
      })
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: '密碼至少需要 8 個字元'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()
    const existingUser = await User.findOne({ email: normalizedEmail })

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: '這個 Email 已經註冊過了'
      })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword
    })

    res.status(201).json({
      success: true,
      message: '註冊成功',
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (error) {
    console.error('Register error:', error.message)
    res.status(500).json({
      success: false,
      message: '註冊失敗，請稍後再試'
    })
  }
})

// 使用者登入
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: '請輸入 Email 和密碼'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()
    const user = await User.findOne({ email: normalizedEmail })

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email 或密碼錯誤'
      })
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Email 或密碼錯誤'
      })
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET 未設定')
    }

    const token = jwt.sign(
      { userId: user._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    res.json({
      success: true,
      message: '登入成功',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (error) {
    console.error('Login error:', error.message)
    res.status(500).json({
      success: false,
      message: '登入失敗，請稍後再試'
    })
  }
})

// 取得目前登入使用者
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password')

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '找不到使用者'
      })
    }

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    })
  } catch (error) {
    console.error('Get user error:', error.message)
    res.status(500).json({
      success: false,
      message: '取得使用者資料失敗'
    })
  }
})

// 使用者路由測試
router.get('/debug', (req, res) => {
  res.json({
    success: true,
    message: 'userRoutes 已成功載入！'
  })
})

module.exports = router
