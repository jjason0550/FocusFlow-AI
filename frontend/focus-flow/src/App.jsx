import { useState, useEffect, useCallback } from 'react'
import './App.css'
import AIChat from './AIChat'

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


function getYouTubeVideoId(url) {
  const embedUrl = getYouTubeEmbedUrl(url)

  if (!embedUrl) return ''

  return embedUrl.split('/').pop()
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
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [expandedCourseId, setExpandedCourseId] = useState('')
  const [courseSearch, setCourseSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('all')
  const [courseLoading, setCourseLoading] = useState(false)
  const [courseMessage, setCourseMessage] = useState('')
  const [youtubeMessage, setYoutubeMessage] = useState('')
  const [captionFiles, setCaptionFiles] = useState({})
  const [videoUrlInputs, setVideoUrlInputs] = useState({})
  const [videoNoteInputs, setVideoNoteInputs] = useState({})
  const [videoNoteStates, setVideoNoteStates] = useState({})
  const [captionLanguages, setCaptionLanguages] = useState({})
  const [captionUploadStates, setCaptionUploadStates] = useState({})
  const [knowledgeBaseStates, setKnowledgeBaseStates] = useState({})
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
    if (
      selectedCourseId &&
      !courses.some(course => course._id === selectedCourseId)
    ) {
      setSelectedCourseId('')
    }
  }, [courses, selectedCourseId])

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
    setSelectedCourseId('')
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

      // Automatically retrieve YouTube metadata after saving the course
      const savedCourseId =
        data.data?._id || editingCourseId

      const submittedVideoUrl =
        typeof courseForm.videoUrl === 'string'
          ? courseForm.videoUrl.trim()
          : ''

      if (submittedVideoUrl && savedCourseId) {
        try {
          const metadataResponse = await fetch(
            `${API_URL}/courses/${savedCourseId}/youtube`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
              },
              body: JSON.stringify({
                videoUrl: submittedVideoUrl
              })
            }
          )

          const metadataData = await metadataResponse.json()

          if (!metadataResponse.ok || !metadataData.success) {
            throw new Error(
              metadataData.message || 'YouTube 資訊讀取失敗'
            )
          }

          setYoutubeMessage(
            `YouTube 資訊讀取成功：${metadataData.data?.title || '影片'}`
          )
        } catch (metadataError) {
          console.error(
            'YouTube metadata error:',
            metadataError.message
          )

          setYoutubeMessage(
            `課程已儲存，但 YouTube 資訊讀取失敗：${metadataError.message}`
          )
        }
      } else {
        setYoutubeMessage('')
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



  const handleAddCourseVideo = async (course) => {
    const videoUrl = (videoUrlInputs[course._id] || '').trim()

    if (!videoUrl) {
      window.alert('隢?頛詨 YouTube 敶梁?蝬脣?')
      return
    }

    setCourseLoading(true)
    setCourseMessage('')

    try {
      const response = await fetch(`${API_URL}/courses/${course._id}/videos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ videoUrl })
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.message || '?啣?敶梁?憭望?')
      }

      setVideoUrlInputs(current => ({
        ...current,
        [course._id]: ''
      }))

      setCourseMessage('\u5f71\u7247\u65b0\u589e\u6210\u529f\uff1a' + (result.data?.title || 'YouTube'))
      await loadCourses()
    } catch (error) {
      setCourseMessage('Failed to add video: ' + error.message)
    } finally {
      setCourseLoading(false)
    }
  }
  const handleLoadKnowledgeBase = async (course) => {
    setKnowledgeBaseStates(current => ({
      ...current,
      [course._id]: {
        loading: true,
        loaded: false,
        items: [],
        error: ''
      }
    }))

    try {
      const response = await fetch(
        API_URL + '/courses/' + course._id + '/knowledge-base',
        {
          headers: {
            Authorization: 'Bearer ' + token
          }
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || '讀取知識庫失敗'
        )
      }

      setKnowledgeBaseStates(current => ({
        ...current,
        [course._id]: {
          loading: false,
          loaded: true,
          items: Array.isArray(result.data) ? result.data : [],
          error: ''
        }
      }))

    } catch (error) {
      console.error('Knowledge-base error:', error)

      setKnowledgeBaseStates(current => ({
        ...current,
        [course._id]: {
          loading: false,
          loaded: false,
          items: [],
          error: error.message
        }
      }))
    }
  }

  const handleSaveVideoNote = async (course, video) => {
    const videoId =
      video?.videoId ||
      getYouTubeVideoId(video?.videoUrl || '')

    if (!videoId) {
      window.alert('\u627e\u4e0d\u5230\u6709\u6548\u7684 YouTube \u5f71\u7247 ID')
      return
    }

    const noteKey = course._id + ':' + videoId

    const savedNote = (course.videoNotes || []).find(
      note => note.videoId === videoId
    )

    const content = String(
      videoNoteInputs[noteKey] ?? savedNote?.content ?? ''
    )

    if (content.length > 30000) {
      window.alert('\u7b46\u8a18\u4e0d\u53ef\u8d85\u904e 30000 \u5b57')
      return
    }

    setVideoNoteStates(current => ({
      ...current,
      [noteKey]: {
        loading: true,
        success: false,
        message: '\u6b63\u5728\u5132\u5b58\u7b46\u8a18\u4e26\u5efa\u7acb AI \u7d22\u5f15...'
      }
    }))

    try {
      const response = await fetch(
        API_URL + '/courses/' + course._id +
        '/videos/' + videoId + '/notes',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token
          },
          body: JSON.stringify({ content })
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        if (result.saved) {
          throw new Error(
            '\u7b46\u8a18\u53ef\u80fd\u5df2\u5132\u5b58\uff0c\u4f46 AI \u7d22\u5f15\u5931\u6557\uff1a' +
            (result.detail || result.message || 'Indexing failed')
          )
        }

        throw new Error(
          result.detail ||
          result.message ||
          'Failed to save video note'
        )
      }

      setVideoNoteInputs(current => ({
        ...current,
        [noteKey]: content
      }))

      setVideoNoteStates(current => ({
        ...current,
        [noteKey]: {
          loading: false,
          success: true,
          message:
            '\u7b46\u8a18\u5132\u5b58\u6210\u529f\uff01AI \u7d22\u5f15\u5df2\u5efa\u7acb\uff0c\u5171 ' +
            (result.data?.chunkCount ?? 0) +
            ' \u500b\u7247\u6bb5\u3002'
        }
      }))

      await loadCourses()
    } catch (error) {
      setVideoNoteStates(current => ({
        ...current,
        [noteKey]: {
          loading: false,
          success: false,
          message: error.message || 'Save note failed'
        }
      }))
    }
  }
  const handleCaptionUpload = async (course, video) => {
    const videoId =
      video?.videoId ||
      getYouTubeVideoId(video?.videoUrl || '')

    if (!videoId) {
      window.alert('\u627e\u4e0d\u5230\u6709\u6548\u7684 YouTube \u5f71\u7247 ID')
      return
    }

    const captionKey = `${course._id}:${videoId}`
    const file = captionFiles[captionKey]

    if (!file) {
      window.alert('\u8acb\u5148\u9078\u64c7\u6b64\u5f71\u7247\u7684\u5b57\u5e55\u6a94\u6848')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      window.alert('\u5b57\u5e55\u6a94\u6848\u4e0d\u53ef\u8d85\u904e 10 MB')
      return
    }

    const extension = file.name.split('.').pop().toLowerCase()

    if (!['srt', 'vtt', 'txt'].includes(extension)) {
      window.alert('\u50c5\u652f\u63f4 SRT\u3001VTT\u3001TXT \u5b57\u5e55\u683c\u5f0f')
      return
    }

    const confirmed = window.confirm(
      '\u8acb\u78ba\u8a8d\u4f60\u64c1\u6709\u5b57\u5e55\u6a94\u6848\u7684\u4f7f\u7528\u6b0a\uff0c\u6216\u5df2\u53d6\u5f97\u6388\u6b0a\u518d\u4e0a\u50b3\u3002\n\u4e0a\u50b3\u5f8c\u6703\u5c07\u5b57\u5e55\u5167\u5bb9\u7528\u65bc\u6b64\u8ab2\u7a0b\u7684 AI \u77e5\u8b58\u6aa2\u7d22\u3002'
    )

    if (!confirmed) return

    const formData = new FormData()

    formData.append('caption', file)
    formData.append('videoId', videoId)
    formData.append(
      'language',
      captionLanguages[captionKey] || 'zh'
    )
    formData.append('rightsConfirmed', 'true')

    setCaptionUploadStates(current => ({
      ...current,
      [captionKey]: {
        loading: true,
        message: '\u6b63\u5728\u4e0a\u50b3\u5b57\u5e55\u4e26\u5efa\u7acb AI \u77e5\u8b58\u8cc7\u6599...',
        success: false
      }
    }))

    try {
      const response = await fetch(
        API_URL + '/courses/' + course._id + '/captions',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + token
          },
          body: formData
        }
      )

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.detail ||
          result.message ||
          'Caption import failed'
        )
      }

      setCaptionFiles(current => ({
        ...current,
        [captionKey]: null
      }))

      setCaptionUploadStates(current => ({
        ...current,
        [captionKey]: {
          loading: false,
          success: true,
          message:
            '\u5b57\u5e55\u532f\u5165\u6210\u529f\uff0c\u5df2\u5efa\u7acb ' +
            (result.data?.chunkCount ?? 0) +
            ' \u500b\u6587\u5b57\u7247\u6bb5\u3002'
        }
      }))

      await loadCourses()
    } catch (error) {
      console.error('Caption upload error:', error)

      setCaptionUploadStates(current => ({
        ...current,
        [captionKey]: {
          loading: false,
          success: false,
          message: '\u5b57\u5e55\u4e0a\u50b3\u5931\u6557\uff1a' + error.message
        }
      }))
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

  const filteredCourses = courses.filter(course => {
    const query = courseSearch.trim().toLocaleLowerCase()
    const searchableText = [
      course.title,
      course.description,
      course.teacher
    ].join(' ').toLocaleLowerCase()

    const matchesSearch = !query || searchableText.includes(query)

    const record = learningRecords.find(
      item => item.courseId?._id === course._id
    )
    const progress = Number(record?.progress) || 0
    const completed = Boolean(record?.completed) || progress >= 100

    const matchesFilter =
      courseFilter === 'all' ||
      (courseFilter === 'in-progress' && progress > 0 && !completed) ||
      (courseFilter === 'not-started' && progress === 0 && !completed) ||
      (courseFilter === 'completed' && completed)

    return matchesSearch && matchesFilter
  })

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

            {courses.length > 0 && (
              <div className="course-toolbar">
                <label className="course-search">
                  <span className="sr-only">搜尋課程</span>
                  <span className="course-search-icon" aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    value={courseSearch}
                    onChange={event => setCourseSearch(event.target.value)}
                    placeholder="搜尋課程名稱、描述或老師..."
                  />
                  {courseSearch && (
                    <button
                      type="button"
                      className="course-search-clear"
                      onClick={() => setCourseSearch('')}
                      aria-label="清除搜尋"
                    >
                      ×
                    </button>
                  )}
                </label>

                <label className="course-filter">
                  <span>學習狀態</span>
                  <select
                    value={courseFilter}
                    onChange={event => setCourseFilter(event.target.value)}
                  >
                    <option value="all">全部課程</option>
                    <option value="not-started">尚未開始</option>
                    <option value="in-progress">學習中</option>
                    <option value="completed">已完成</option>
                  </select>
                </label>

                <span className="course-result-count">
                  顯示 {filteredCourses.length} / {courses.length} 門課程
                </span>
              </div>
            )}

            {youtubeMessage && (
              <p className="form-message" role="status">
                {youtubeMessage}
              </p>
            )}

            {courses.length > 0 && filteredCourses.length === 0 && (
              <div className="empty-state course-filter-empty">
                <span>🔎</span>
                <h3>找不到符合條件的課程</h3>
                <p>試試其他關鍵字，或切換學習狀態篩選。</p>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setCourseSearch('')
                    setCourseFilter('all')
                  }}
                >
                  清除篩選
                </button>
              </div>
            )}

            <div className="course-grid">
              {filteredCourses.map(course => {
                const learningRecord = learningRecords.find(
                  record => record.courseId?._id === course._id
                )

                const courseProgress = Math.min(
                  100,
                  Math.max(0, Number(learningRecord?.progress) || 0)
                )
                const isCourseCompleted = Boolean(learningRecord?.completed) || courseProgress >= 100

                const courseVideos =
                  Array.isArray(course.videos) && course.videos.length > 0
                    ? course.videos
                    : (course.youtubeVideoId || course.videoUrl
                        ? [{
                            videoId: course.youtubeVideoId || getYouTubeVideoId(course.videoUrl),
                            videoUrl: course.videoUrl || '',
                            title: course.youtubeTitle || course.title || 'Course video',
                            channelTitle: course.youtubeChannelTitle || '',
                            thumbnailUrl: course.youtubeThumbnailUrl || '',
                            durationSeconds: course.youtubeDurationSeconds || 0
                          }]
                        : [])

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

                    <div className="course-summary">
                      <div className="course-summary-meta">
                        <span>{courseVideos.length} 部影片</span>
                        <span className={isCourseCompleted ? 'course-status completed' : 'course-status'}>
                          {isCourseCompleted ? '已完成' : courseProgress > 0 ? '學習中' : '尚未開始'}
                        </span>
                        <strong>{courseProgress}%</strong>
                      </div>
                      <div className="course-summary-track">
                        <div className="course-summary-fill" style={{ width: `${courseProgress}%` }} />
                      </div>
                      <button
                        type="button"
                        className="course-open-button"
                        onClick={() => {
                          setExpandedCourseId(expandedCourseId === course._id ? '' : course._id)
                          setSelectedCourseId(course._id)
                        }}
                        aria-expanded={expandedCourseId === course._id}
                      >
                        {expandedCourseId === course._id ? '收合學習工作區' : '開啟學習工作區'}
                        <span aria-hidden="true">{expandedCourseId === course._id ? '−' : '+'}</span>
                      </button>
                    </div>

                    {expandedCourseId === course._id && (
                      <div className="course-workspace">
                    <div
                      className="add-video-panel"
                      style={{
                        margin: '16px 0',
                        padding: '14px',
                        border: '1px solid var(--border-color, #d1d5db)',
                        borderRadius: '10px'
                      }}
                    >
                      <h4>{'\u65b0\u589e YouTube \u5f71\u7247'}</h4>

                      <input
                        type="url"
                        placeholder={'\u8cbc\u4e0a YouTube \u5f71\u7247\u7db2\u5740'}
                        value={videoUrlInputs[course._id] || ''}
                        onChange={event =>
                          setVideoUrlInputs(current => ({
                            ...current,
                            [course._id]: event.target.value
                          }))
                        }
                      />

                      <button
                        type="button"
                        className="secondary-button"
                        disabled={
                          courseLoading ||
                          !(videoUrlInputs[course._id] || '').trim()
                        }
                        onClick={() => handleAddCourseVideo(course)}
                      >
                        {'\u65b0\u589e\u5f71\u7247'}
                      </button>
                    </div>

                    {courseVideos.length === 0 ? (
                      <p className="form-message">
                        {'\u5c1a\u672a\u65b0\u589e YouTube \u5f71\u7247\u3002'}
                      </p>
                    ) : (
                      <div className="course-videos-list">
                        {courseVideos.map((video, index) => {
                          const videoUrl =
                            video.videoUrl ||
                            (video.videoId
                              ? `https://www.youtube.com/watch?v=${video.videoId}`
                              : '')

                          const videoId =
                            video.videoId || getYouTubeVideoId(videoUrl)

                          const captionKey =
                            course._id + ':' + (videoId || 'video-' + index)

                          const noteKey = captionKey

                          const savedNote = (course.videoNotes || []).find(
                            note => note.videoId === videoId
                          )

                          const videoTitle =
                            video.title || 'YouTube video ' + (index + 1)

                          const videoChannel =
                            video.channelTitle || ''

                          const durationSeconds =
                            Number(video.durationSeconds) || 0

                          const embedUrl =
                            getYouTubeEmbedUrl(videoUrl)

                          const uploadState =
                            captionUploadStates[captionKey]

                          return (
                            <div
                              className="course-video-item"
                              key={videoId || captionKey}
                              style={{
                                margin: '16px 0',
                                padding: '14px',
                                border: '1px solid var(--border-color, #d1d5db)',
                                borderRadius: '10px'
                              }}
                            >
                              <h4>
                                {'\u5f71\u7247'} {index + 1}: {videoTitle}
                              </h4>

                              {video.thumbnailUrl && (
                                <img
                                  src={video.thumbnailUrl}
                                  alt={videoTitle}
                                  loading="lazy"
                                  style={{
                                    width: '160px',
                                    maxWidth: '40%',
                                    height: 'auto',
                                    borderRadius: '8px',
                                    objectFit: 'cover'
                                  }}
                                />
                              )}

                              {videoChannel && (
                                <p>
                                  {'\u983b\u9053\uff1a'}{videoChannel}
                                </p>
                              )}

                              {durationSeconds > 0 && (
                                <p>
                                  {'\u5f71\u7247\u9577\u5ea6\uff1a'}
                                  {Math.floor(durationSeconds / 60)}:
                                  {String(durationSeconds % 60).padStart(2, '0')}
                                </p>
                              )}

                              {embedUrl && (
                                <div className="course-video">
                                  <iframe
                                    src={embedUrl}
                                    title={videoTitle}
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                    referrerPolicy="strict-origin-when-cross-origin"
                                    allowFullScreen
                                  />
                                </div>
                              )}

                              <div
                                className="video-note-panel"
                                style={{
                                  margin: '16px 0',
                                  padding: '14px',
                                  border: '1px solid var(--border-color, #d1d5db)',
                                  borderRadius: '10px'
                                }}
                              >
                                <h4>{'\u{5f71}\u{7247}\u{5b78}\u{7fd2}\u{7b46}\u{8a18}'}</h4>

                                <p>
                                  {'\u8a18\u9304\u6b64\u5f71\u7247\u7684\u91cd\u9ede\u3001\u89c0\u5ff5\u8207\u5b78\u7fd2\u5fc3\u5f97\uff0c\u5132\u5b58\u5f8c\u6703\u52a0\u5165\u8ab2\u7a0b AI \u77e5\u8b58\u5eab\u3002'}
                                </p>

                                <textarea
                                  value={
                                    videoNoteInputs[noteKey] ??
                                    savedNote?.content ??
                                    ''
                                  }
                                  onChange={event =>
                                    setVideoNoteInputs(current => ({
                                      ...current,
                                      [noteKey]: event.target.value
                                    }))
                                  }
                                  placeholder={'\u5728\u9019\u88e1\u8f38\u5165\u5f71\u7247\u5b78\u7fd2\u7b46\u8a18...'}
                                  rows={6}
                                  maxLength={30000}
                                  style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    resize: 'vertical',
                                    padding: '10px',
                                    borderRadius: '8px'
                                  }}
                                />

                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '12px',
                                    marginTop: '10px',
                                    flexWrap: 'wrap'
                                  }}
                                >
                                  <small>
                                    {
                                      (
                                        videoNoteInputs[noteKey] ??
                                        savedNote?.content ??
                                        ''
                                      ).length
                                    } / 30000
                                  </small>

                                  <button
                                    type="button"
                                    className="primary-button"
                                    disabled={
                                      !videoId ||
                                      videoNoteStates[noteKey]?.loading
                                    }
                                    onClick={() =>
                                      handleSaveVideoNote(course, {
                                        ...video,
                                        videoId,
                                        videoUrl
                                      })
                                    }
                                  >
                                    {videoNoteStates[noteKey]?.loading
                                      ? '\u6b63\u5728\u5132\u5b58...'
                                      : '\u5132\u5b58\u7b46\u8a18\u4e26\u5efa\u7acb AI \u7d22\u5f15'}
                                  </button>
                                </div>

                                {videoNoteStates[noteKey]?.message && (
                                  <p
                                    className="form-message"
                                    role="status"
                                    style={{
                                      color: videoNoteStates[noteKey].success
                                        ? '#16a34a'
                                        : undefined
                                    }}
                                  >
                                    {videoNoteStates[noteKey].message}
                                  </p>
                                )}
                              </div>
                              <div
                                className="caption-upload-panel"
                                style={{
                                  margin: '16px 0 0',
                                  padding: '14px',
                                  border: '1px solid var(--border-color, #d1d5db)',
                                  borderRadius: '10px'
                                }}
                              >
                                <h4>{'\u5b57\u5e55\u8207 AI \u77e5\u8b58\u5eab'}</h4>

                                <label>
                                  {'\u5b57\u5e55\u8a9e\u8a00'}
                                  <select
                                    value={captionLanguages[captionKey] || 'zh'}
                                    onChange={event =>
                                      setCaptionLanguages(current => ({
                                        ...current,
                                        [captionKey]: event.target.value
                                      }))
                                    }
                                  >
                                    <option value="zh">{'\u7e41\u9ad4\u4e2d\u6587'}</option>
                                    <option value="en">English</option>
                                    <option value="ja">{'\u65e5\u6587'}</option>
                                    <option value="ko">{'\u97d3\u6587'}</option>
                                  </select>
                                </label>

                                <label style={{ display: 'block', margin: '12px 0' }}>
                                  {'\u9078\u64c7\u5b57\u5e55\u6a94\u6848'}
                                  <input
                                    type="file"
                                    accept=".srt,.vtt,.txt"
                                    onChange={event =>
                                      setCaptionFiles(current => ({
                                        ...current,
                                        [captionKey]: event.target.files?.[0] || null
                                      }))
                                    }
                                  />
                                </label>

                                {captionFiles[captionKey] ? (
                                  <p>
                                    {captionFiles[captionKey].name}
                                  </p>
                                ) : (
                                  <p>
                                    {'\u5c1a\u672a\u9078\u64c7\u5b57\u5e55\u6a94\u6848'}
                                  </p>
                                )}

                                <button
                                  type="button"
                                  className="primary-button"
                                  disabled={
                                    !videoId ||
                                    !captionFiles[captionKey] ||
                                    uploadState?.loading
                                  }
                                  onClick={() =>
                                    handleCaptionUpload(course, {
                                      ...video,
                                      videoId,
                                      videoUrl
                                    })
                                  }
                                >
                                  {uploadState?.loading
                                    ? '\u6b63\u5728\u532f\u5165\u5b57\u5e55...'
                                    : '\u4e0a\u50b3\u5b57\u5e55\u4e26\u5efa\u7acb\u77e5\u8b58\u5eab'}
                                </button>

                                {uploadState?.message && (
                                  <p
                                    className="form-message"
                                    role="status"
                                    style={{
                                      color: uploadState.success
                                        ? '#16a34a'
                                        : undefined
                                    }}
                                  >
                                    {uploadState.message}
                                  </p>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                    <div
                      className="knowledge-management-panel"
                      style={{
                        margin: '14px 0',
                        padding: '14px',
                        border: '1px solid var(--border-color, #d1d5db)',
                        borderRadius: '10px'
                      }}
                    >
                      <h4>📚 課程知識庫管理</h4>

                      <p>
                        查看這門課程已建立的影片知識庫及檔案狀態。
                      </p>

                      <button
                        type="button"
                        className="secondary-button"
                        disabled={
                          knowledgeBaseStates[course._id]?.loading
                        }
                        onClick={() => handleLoadKnowledgeBase(course)}
                      >
                        {knowledgeBaseStates[course._id]?.loading
                          ? '正在讀取知識庫...'
                          : knowledgeBaseStates[course._id]?.loaded
                            ? '重新整理知識庫'
                            : '查看知識庫'}
                      </button>

                      {knowledgeBaseStates[course._id]?.error && (
                        <p className="form-message" role="alert">
                          讀取失敗：
                          {knowledgeBaseStates[course._id].error}
                        </p>
                      )}

                      {knowledgeBaseStates[course._id]?.loaded && (
                        <div style={{ marginTop: '14px' }}>
                          <strong>
                            共
                            {knowledgeBaseStates[course._id].items.length}
                            部影片
                          </strong>

                          {knowledgeBaseStates[course._id].items.length === 0 ? (
                            <p>目前尚無已建立的影片知識庫。</p>
                          ) : (
                            knowledgeBaseStates[course._id].items.map(source => (
                              <div
                                key={source.videoId}
                                style={{
                                  marginTop: '12px',
                                  padding: '12px',
                                  borderRadius: '8px',
                                  background: 'var(--surface-secondary, #f5f5f5)',
                                  overflowWrap: 'anywhere'
                                }}
                              >
                                <strong>
                                  {source.title ||
                                    'YouTube 影片 ' + source.videoId}
                                </strong>

                                <p>
                                  頻道：
                                  {source.channelTitle || '未提供'}
                                </p>

                                <p>
                                  字幕語言：
                                  {source.language || '未提供'}
                                </p>

                                <p>
                                  匯入時間：
                                  {source.importedAt
                                    ? new Date(source.importedAt).toLocaleString()
                                    : '未提供'}
                                </p>

                                <p>
                                  知識片段：
                                  {source.chunkCount || 0}
                                  個
                                </p>

                                <p>
                                  知識庫狀態：
                                  {source.status === 'ready'
                                    ? '✓ 檔案完整'
                                    : source.status === 'invalid'
                                      ? '檔案格式有問題'
                                      : '檔案不完整'}
                                </p>

                                <p>
                                  分段檔：
                                  {source.files?.segments?.exists
                                    ? '✓ 存在'
                                    : '✗ 不存在'}
                                </p>

                                <p>
                                  向量檔：
                                  {source.files?.embeddings?.exists
                                    ? '✓ 存在'
                                    : '✗ 不存在'}
                                </p>

                                <a
                                  href={source.videoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  開啟 YouTube 影片
                                </a>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>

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
                        className={
                          selectedCourseId === course._id
                            ? 'primary-button'
                            : 'secondary-button'
                        }
                        onClick={() => setSelectedCourseId(course._id)}
                        aria-pressed={selectedCourseId === course._id}
                      >
                        {selectedCourseId === course._id
                          ? '目前 AI 使用中'
                          : '選擇此課程'}
                      </button>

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
                      </div>
                    )}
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

<AIChat token={token} courseId={selectedCourseId} />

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
