import { useState, useEffect, useCallback } from 'react'
import './App.css'

const API_URL = 'http://localhost:4000/api'

function getYouTubeEmbedUrl(url) {
  if (!url || typeof url !== 'string') return ''

  try {
    const parsedUrl = new URL(url.trim())
    const hostname = parsedUrl.hostname.toLowerCase()
    let videoId = ''

    if (hostname === 'youtu.be') {
      videoId = parsedUrl.pathname.slice(1).split('/')[0]
    } else if (
      hostname === 'youtube.com' ||
      hostname === 'www.youtube.com' ||
      hostname === 'm.youtube.com' ||
      hostname === 'youtube-nocookie.com' ||
      hostname === 'www.youtube-nocookie.com'
    ) {
      if (parsedUrl.pathname === '/watch') {
        videoId = parsedUrl.searchParams.get('v') || ''
      } else if (
        parsedUrl.pathname.startsWith('/embed/') ||
        parsedUrl.pathname.startsWith('/shorts/')
      ) {
        videoId = parsedUrl.pathname.split('/')[2] || ''
      }
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return ''

    return `https://www.youtube-nocookie.com/embed/${videoId}`
  } catch {
    return ''
  }
}

function App() {
  const [backendStatus, setBackendStatus] = useState('checking')
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(
    () => localStorage.getItem('focusflow_token') || ''
  )
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState({
    name: '',
    email: '',
    password: ''
  })
  const [authMessage, setAuthMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(false)

  const [courses, setCourses] = useState([])
  const [courseLoading, setCourseLoading] = useState(false)
  const [courseMessage, setCourseMessage] = useState('')
  const [showCourseForm, setShowCourseForm] = useState(false)
  const [editingCourseId, setEditingCourseId] = useState(null)
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    teacher: '',
    videoUrl: ''
  })

  const [learningRecords, setLearningRecords] = useState([])
  const [learningLoading, setLearningLoading] = useState(false)
  const [learningMessage, setLearningMessage] = useState('')
  const [editingProgressCourseId, setEditingProgressCourseId] = useState(null)
  const [progressInput, setProgressInput] = useState(0)
  const [watchedMinutesInput, setWatchedMinutesInput] = useState(0)
  const [progressSaving, setProgressSaving] = useState(false)

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await fetch(`${API_URL}/test`)
        if (!response.ok) throw new Error('Backend unavailable')
        setBackendStatus('online')
      } catch {
        setBackendStatus('offline')
      }
    }

    checkBackend()
  }, [])

  const loadCourses = useCallback(async () => {
    if (!token) return

    setCourseLoading(true)

    try {
      const response = await fetch(`${API_URL}/courses`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '載入課程失敗')
      }

      setCourses(Array.isArray(data.data) ? data.data : [])
    } catch (error) {
      setCourseMessage(error.message)
    } finally {
      setCourseLoading(false)
    }
  }, [token])

  const loadLearningRecords = useCallback(async () => {
    if (!token) return

    setLearningLoading(true)

    try {
      const response = await fetch(`${API_URL}/learning`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '載入學習紀錄失敗')
      }

      setLearningRecords(Array.isArray(data.data) ? data.data : [])
    } catch (error) {
      setLearningMessage(error.message)
    } finally {
      setLearningLoading(false)
    }
  }, [token])

  useEffect(() => {
    const restoreLogin = async () => {
      if (!token) return

      try {
        const response = await fetch(`${API_URL}/users/me`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.message || '登入狀態已失效')
        }

        setUser(data.user)
        await Promise.all([loadCourses(), loadLearningRecords()])
      } catch {
        localStorage.removeItem('focusflow_token')
        setToken('')
        setUser(null)
      }
    }

    restoreLogin()
  }, [token, loadCourses, loadLearningRecords])

  const handleAuth = async (event) => {
    event.preventDefault()
    setAuthLoading(true)
    setAuthMessage('')

    const endpoint = authMode === 'login' ? 'login' : 'register'

    try {
      const response = await fetch(`${API_URL}/users/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(authForm)
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '操作失敗')
      }

      if (authMode === 'register') {
        setAuthMessage('註冊成功！請登入帳號。')
        setAuthMode('login')
        setAuthForm({
          name: '',
          email: authForm.email,
          password: ''
        })
      } else {
        localStorage.setItem('focusflow_token', data.token)
        setToken(data.token)
        setUser(data.user)
        setAuthMessage('登入成功！')
      }
    } catch (error) {
      setAuthMessage(error.message)
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('focusflow_token')
    setToken('')
    setUser(null)
    setCourses([])
    setLearningRecords([])
    setAuthMessage('')
    setCourseMessage('')
    setLearningMessage('')
    setAuthMode('login')
  }

  const handleSaveCourse = async (event) => {
    event.preventDefault()

    if (!courseForm.title.trim()) {
      setCourseMessage('請輸入課程名稱')
      return
    }

    setCourseLoading(true)
    setCourseMessage('')

    const isEditing = Boolean(editingCourseId)
    const url = isEditing
      ? `${API_URL}/courses/${editingCourseId}`
      : `${API_URL}/courses`

    try {
      const response = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(courseForm)
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '儲存課程失敗')
      }

      setCourseMessage(isEditing ? '課程修改成功！' : '課程新增成功！')
      setCourseForm({
        title: '',
        description: '',
        teacher: '',
        videoUrl: ''
      })
      setEditingCourseId(null)
      setShowCourseForm(false)

      await loadCourses()
    } catch (error) {
      setCourseMessage(error.message)
    } finally {
      setCourseLoading(false)
    }
  }

  const handleEditCourse = (course) => {
    setEditingCourseId(course._id)
    setCourseForm({
      title: course.title || '',
      description: course.description || '',
      teacher: course.teacher || '',
      videoUrl: course.videoUrl || ''
    })
    setShowCourseForm(true)
    setCourseMessage('')
  }

  const handleDeleteCourse = async (courseId) => {
    const confirmed = window.confirm('確定要刪除這門課程嗎？')

    if (!confirmed) return

    setCourseLoading(true)
    setCourseMessage('')

    try {
      const response = await fetch(`${API_URL}/courses/${courseId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '刪除課程失敗')
      }

      setCourseMessage('課程刪除成功！')
      await loadCourses()
    } catch (error) {
      setCourseMessage(error.message)
    } finally {
      setCourseLoading(false)
    }
  }

  const saveLearningProgress = async (courseId) => {
    const progress = Math.min(100, Math.max(0, Number(progressInput) || 0))
    const watchedMinutes = Math.max(0, Number(watchedMinutesInput) || 0)

    setProgressSaving(true)
    setLearningMessage('')

    try {
      const response = await fetch(`${API_URL}/learning/${courseId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          progress,
          watchedDuration: watchedMinutes * 60,
          completed: progress === 100
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || '儲存學習進度失敗')
      }

      setLearningMessage('學習進度儲存成功！')
      setEditingProgressCourseId(null)

      await loadLearningRecords()
    } catch (error) {
      setLearningMessage(error.message)
    } finally {
      setProgressSaving(false)
    }
  }


  const handleEditProgress = (courseId) => {
    const record = learningRecords.find(
      item => item.courseId?._id === courseId
    )

    setEditingProgressCourseId(courseId)
    setProgressInput(record?.progress ?? 0)
    setWatchedMinutesInput(
      Math.floor((Number(record?.watchedDuration) || 0) / 60)
    )
    setLearningMessage('')
  }

  const cancelEditProgress = () => {
    setEditingProgressCourseId(null)
    setProgressInput(0)
    setWatchedMinutesInput(0)
  }

  const completedCourses = learningRecords.filter(
    record => record.completed
  ).length

  const totalWatchedMinutes = Math.floor(
    learningRecords.reduce(
      (total, record) => total + (Number(record.watchedDuration) || 0),
      0
    ) / 60
  )

  const averageProgress = learningRecords.length
    ? Math.round(
        learningRecords.reduce(
          (total, record) => total + (Number(record.progress) || 0),
          0
        ) / learningRecords.length
      )
    : 0

  return (
    <div className="app">
      <nav className="navbar">
        <div>
          <h1 className="brand">FocusFlow AI</h1>
          <span className="nav-subtitle">智慧學習管理平台</span>
        </div>

        {user && (
          <button className="secondary-button" onClick={handleLogout}>
            登出
          </button>
        )}
      </nav>

      <div className="backend-status">
        <span className={`status-dot ${backendStatus === 'online' ? 'online' : ''}`} />
        {backendStatus === 'online'
          ? '後端服務已連線'
          : backendStatus === 'checking'
            ? '正在檢查後端服務...'
            : '後端服務未連線'}
      </div>

      <main className="main-content">

        {!user && (
          <>
            <section className="hero">
              <span className="hero-tag">AI POWERED LEARNING PLATFORM</span>
              <h1>讓學習更有方向，讓進步看得見</h1>
              <p>
                FocusFlow AI 幫助你管理課程、追蹤學習進度，
                記錄每一次努力，建立更有效率的學習習慣。
              </p>
            </section>

            <section className="features">
              <div className="feature-card">
                <span>📚</span>
                <h3>課程管理</h3>
                <p>集中管理課程內容與學習資源。</p>
              </div>

              <div className="feature-card">
                <span>📈</span>
                <h3>進度追蹤</h3>
                <p>即時掌握每堂課的完成比例。</p>
              </div>

              <div className="feature-card">
                <span>🤖</span>
                <h3>智慧學習</h3>
                <p>透過數據了解自己的學習狀況。</p>
              </div>
            </section>
          </>
        )}

        {!user && (
          <section className="auth-card">
            <div className="auth-tabs">
              <button
                type="button"
                className={authMode === 'login' ? 'active' : ''}
                onClick={() => {
                  setAuthMode('login')
                  setAuthMessage('')
                }}
              >
                登入
              </button>

              <button
                type="button"
                className={authMode === 'register' ? 'active' : ''}
                onClick={() => {
                  setAuthMode('register')
                  setAuthMessage('')
                }}
              >
                註冊
              </button>
            </div>

            <h2>{authMode === 'login' ? '歡迎回來！' : '建立你的帳號'}</h2>

            <p className="form-description">
              {authMode === 'login'
                ? '登入 FocusFlow AI，繼續你的學習旅程。'
                : '註冊帳號，開始管理你的學習進度。'}
            </p>

            <form onSubmit={handleAuth}>

              {authMode === 'register' && (
                <label>
                  姓名
                  <input
                    type="text"
                    value={authForm.name}
                    onChange={event =>
                      setAuthForm({
                        ...authForm,
                        name: event.target.value
                      })
                    }
                    placeholder="請輸入姓名"
                    required
                  />
                </label>
              )}

              <label>
                Email
                <input
                  type="email"
                  value={authForm.email}
                  onChange={event =>
                    setAuthForm({
                      ...authForm,
                      email: event.target.value
                    })
                  }
                  placeholder="請輸入 Email"
                  required
                />
              </label>

              <label>
                密碼
                <input
                  type="password"
                  value={authForm.password}
                  onChange={event =>
                    setAuthForm({
                      ...authForm,
                      password: event.target.value
                    })
                  }
                  placeholder="請輸入密碼（至少 8 個字元）"
                  minLength={8}
                  required
                />
              </label>

              <button
                type="submit"
                className="primary-button"
                disabled={authLoading}
              >
                {authLoading
                  ? '處理中...'
                  : authMode === 'login'
                    ? '登入帳號'
                    : '建立帳號'}
              </button>

              {authMessage && (
                <p className="form-message">{authMessage}</p>
              )}
            </form>
          </section>
        )}

        {user && (
          <section className="dashboard-section">
            <div className="hero">
              <span className="hero-tag">MY LEARNING SPACE</span>
              <h1>你好，{user.name}！</h1>
              <p>歡迎回到 FocusFlow AI，今天也一起持續進步吧！</p>
            </div>

            <div className="dashboard-stats">
              <div className="stat-card">
                <span>已完成課程</span>
                <strong>{completedCourses}</strong>
                <small>門課程</small>
              </div>

              <div className="stat-card">
                <span>累積觀看時間</span>
                <strong>{totalWatchedMinutes}</strong>
                <small>分鐘</small>
              </div>

              <div className="stat-card">
                <span>平均學習進度</span>
                <strong>{averageProgress}%</strong>
                <small>所有學習紀錄</small>
              </div>
            </div>

            <div className="section-heading">
              <div>
                <h2>我的課程</h2>
                <p>管理你的學習內容，持續追蹤每堂課的進度。</p>
              </div>

              <button
                className="primary-button"
                onClick={() => {
                  setEditingCourseId(null)
                  setCourseForm({
                    title: '',
                    description: '',
                    teacher: '',
                    videoUrl: ''
                  })
                  setShowCourseForm(!showCourseForm)
                  setCourseMessage('')
                }}
              >
                + 新增課程
              </button>
            </div>

            {showCourseForm && (
              <form className="course-form" onSubmit={handleSaveCourse}>
                <h3>{editingCourseId ? '編輯課程' : '新增課程'}</h3>

                <label>
                  課程名稱
                  <input
                    type="text"
                    value={courseForm.title}
                    onChange={event =>
                      setCourseForm({
                        ...courseForm,
                        title: event.target.value
                      })
                    }
                    placeholder="請輸入課程名稱"
                    required
                  />
                </label>

                <label>
                  課程描述
                  <textarea
                    value={courseForm.description}
                    onChange={event =>
                      setCourseForm({
                        ...courseForm,
                        description: event.target.value
                      })
                    }
                    placeholder="請輸入課程描述"
                    rows={3}
                  />
                </label>

                <label>
                  授課老師
                  <input
                    type="text"
                    value={courseForm.teacher}
                    onChange={event =>
                      setCourseForm({
                        ...courseForm,
                        teacher: event.target.value
                      })
                    }
                    placeholder="請輸入老師名稱"
                  />
                </label>

                <label>
                  YouTube 影片網址
                  <input
                    type="url"
                    value={courseForm.videoUrl}
                    onChange={event =>
                      setCourseForm({
                        ...courseForm,
                        videoUrl: event.target.value
                      })
                    }
                    placeholder="https://www.youtube.com/watch?v=..."
                  />
                </label>

                <div className="form-actions">
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={courseLoading}
                  >
                    {courseLoading
                      ? '儲存中...'
                      : editingCourseId
                        ? '儲存修改'
                        : '新增課程'}
                  </button>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setShowCourseForm(false)
                      setEditingCourseId(null)
                      setCourseMessage('')
                    }}
                  >
                    取消
                  </button>
                </div>

                {courseMessage && (
                  <p className="form-message">{courseMessage}</p>
                )}
              </form>
            )}

            {courseLoading && <p className="loading-message">正在載入課程...</p>}

            {!courseLoading && courses.length === 0 && (
              <div className="empty-state">
                <span>📚</span>
                <h3>目前還沒有課程</h3>
                <p>點擊「新增課程」，開始建立你的學習清單。</p>
              </div>
            )}

            <div className="course-grid">
              {courses.map(course => {
                const learningRecord = learningRecords.find(
                  record => record.courseId?._id === course._id
                )

                return (
                  <article className="course-card" key={course._id}>
                    <div className="course-icon">📘</div>

                    <h3>{course.title}</h3>

                    <p>
                      {course.description || '目前沒有課程描述。'}
                    </p>

                    <p className="course-teacher">
                      👨‍🏫 授課老師：{course.teacher || '尚未設定'}
                    </p>

                    {getYouTubeEmbedUrl(course.videoUrl) && (
                      <div className="course-video">
                        <iframe
                          src={getYouTubeEmbedUrl(course.videoUrl)}
                          title={`${course.title} 教學影片`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allowFullScreen
                        />
                      </div>
                    )}

                    <div className="learning-progress">
                      <div className="progress-heading">
                        <span>學習進度</span>
                        <strong>{Number(learningRecord?.progress) || 0}%</strong>
                      </div>

                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, Number(learningRecord?.progress) || 0)
                            )}%`
                          }}
                        />
                      </div>

                      <div className="progress-footer">
                        <span>
                          已觀看 {Math.floor(
                            (Number(learningRecord?.watchedDuration) || 0) / 60
                          )} 分鐘
                        </span>

                        <span>
                          {learningRecord?.completed ? '已完成' : '學習中'}
                        </span>
                      </div>
                    </div>

                    <div className="course-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleEditProgress(course._id)}
                      >
                        修改學習進度
                      </button>
                    </div>

                    {editingProgressCourseId === course._id && (
                      <div className="progress-editor">
                        <form
                          className="progress-edit-form"
                          onSubmit={event => {
                            event.preventDefault()
                            saveLearningProgress(course._id)
                          }}
                        >
                          <h4>修改學習紀錄</h4>

                          <label>
                            學習進度（0～100%）
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={progressInput}
                              onChange={event =>
                                setProgressInput(event.target.value)
                              }
                              required
                            />
                          </label>

                          <label>
                            已觀看時間（分鐘）
                            <input
                              type="number"
                              min="0"
                              value={watchedMinutesInput}
                              onChange={event =>
                                setWatchedMinutesInput(event.target.value)
                              }
                              required
                            />
                          </label>

                          <div className="form-actions">
                            <button
                              type="submit"
                              className="primary-button"
                              disabled={progressSaving}
                            >
                              {progressSaving ? '儲存中...' : '儲存進度'}
                            </button>

                            <button
                              type="button"
                              className="secondary-button"
                              onClick={cancelEditProgress}
                            >
                              取消
                            </button>
                          </div>
                        </form>
                      </div>
                    )}

                    <div className="course-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => handleEditCourse(course)}
                      >
                        編輯課程
                      </button>

                      <button
                        type="button"
                        className="danger-button"
                        onClick={() => handleDeleteCourse(course._id)}
                      >
                        刪除課程
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>

            {learningLoading && (
              <p className="loading-message">正在載入學習紀錄...</p>
            )}

            {learningMessage && (
              <p className="form-message">{learningMessage}</p>
            )}
          </section>
        )}

        </main>

        <footer className="footer">
          <p>© 2026 FocusFlow AI. All rights reserved.</p>
          <p>讓每一次學習，都成為進步的開始。</p>
        </footer>
      </div>
    )
}

export default App
