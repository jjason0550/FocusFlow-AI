const jwt = require('jsonwebtoken')

const authMiddleware = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: '請先登入'
      })
    }

    const token = authHeader.split(' ')[1]

    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    req.user = {
      userId: decoded.userId
    }

    next()
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: '登入憑證無效或已過期，請重新登入'
    })
  }
}

module.exports = authMiddleware
