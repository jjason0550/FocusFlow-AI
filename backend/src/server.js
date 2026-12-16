
const express = require('express')
const cors = require('cors')
require('dotenv').config()

const connectDB = require('./config')
const courseRoutes = require('../routes/courseRoutes')
const userRoutes = require('../routes/userRoutes')
const learningRoutes = require('../routes/learningRoutes')
const aiRoutes = require('../routes/aiRoutes')

const app = express()
const PORT = process.env.PORT || 4000

app.use(cors())
app.use(express.json())

// Direct test
app.get('/debug-direct', (req, res) => {
  console.log('DEBUG-DIRECT ROUTE HIT!')
  res.json({
    success: true,
    message: 'Direct route works!'
  })
})

// Course API
app.use('/api/courses', courseRoutes)

// User API
app.use('/api/users', userRoutes)

// Learning Record API
app.use('/api/learning', learningRoutes)

// AI Q&A API（需要登入）
app.use('/api/ai', aiRoutes)

// User direct test
app.get('/api/users/direct-test', (req, res) => {
  console.log('USER DIRECT TEST HIT!')
  res.json({
    success: true,
    message: 'User direct route works!'
  })
})

// General test
app.get('/api/test', (req, res) => {
  res.json({
    success: true,
    message: 'API routes are working!'
  })
})

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    service: 'FocusFlow AI',
    status: 'healthy',
    message: 'Backend is running!'
  })
})

// 404 handler
app.use((req, res) => {
  console.log('404 REQUEST:', req.method, req.originalUrl)
  res.status(404).json({
    success: false,
    message: 'API route not found',
    path: req.originalUrl
  })
})

// Start server
const startServer = async () => {
  try {
    await connectDB()

    app.listen(PORT, () => {
      console.log('FocusFlow AI Backend started!')
      console.log(`http://localhost:${PORT}`)
    })
  } catch (error) {
    console.error('Backend startup failed:', error.message)
  }
}

startServer()
