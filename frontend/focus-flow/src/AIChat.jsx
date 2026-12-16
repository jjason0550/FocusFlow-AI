
import { useState } from 'react'

const API_URL = 'http://localhost:4000/api'

function formatTime(seconds) {
  const totalSeconds = Math.floor(Number(seconds) || 0)
  const minutes = Math.floor(totalSeconds / 60)
  const remainingSeconds = totalSeconds % 60

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
}

function AIChat({ token, courseId }) {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [sources, setSources] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleAsk = async (event) => {
    event.preventDefault()

    if (!question.trim()) {
      setError('請先輸入問題。')
      return
    }

    if (!token) {
      setError('登入狀態已失效，請重新登入。')
      return
    }

    if (!courseId) {
      setError('請先在上方課程卡片選擇一門課程')
      return
    }

    setLoading(true)
    setError('')
    setAnswer('')
    setSources([])

    try {
      const response = await fetch(`${API_URL}/ai/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          course_id: courseId,
          question: question.trim(),
          top_k: 3
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'AI 問答服務發生錯誤。')
      }

      if (!data.success) {
        throw new Error(data.message || '目前無法取得 AI 回答。')
      }

      setAnswer(data.answer || '目前沒有產生回答。')
      setSources(Array.isArray(data.sources) ? data.sources : [])
    } catch (error) {
      setError(error.message || '無法連接 AI 問答服務。')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="ai-chat-section">
      <div className="ai-chat-header">
        <div className="ai-chat-icon">🤖</div>
        <div>
          <span className="ai-chat-tag">AI POWERED LEARNING</span>
          <h2>AI 課程智慧問答</h2>
          <p>
            根據課程影片字幕與個人學習筆記回答問題，快速找到需要複習的知識。
          </p>
        </div>
      </div>

      {!courseId && (
        <p className="ai-chat-notice">
          請先選擇課程，再開始詢問 AI。
        </p>
      )}

      <form className="ai-chat-form" onSubmit={handleAsk}>
        <label htmlFor="ai-question">你想了解什麼？</label>

        <textarea
          id="ai-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="例如：第一支影片提到哪些重要觀念？"
          rows={3}
          maxLength={500}
          disabled={loading}
        />

        <div className="ai-chat-form-footer">
          <span>{question.length}/500</span>

          <button
            type="submit"
            className="primary-button"
            disabled={loading || !courseId || !question.trim()}
          >
            {loading ? 'AI 正在思考...' : '送出問題'}
          </button>
        </div>
      </form>

      {loading && (
        <div className="ai-loading">
          <span className="ai-loading-dot" />
          正在搜尋課程字幕與學習筆記，請稍候...
        </div>
      )}

      {error && (
        <div className="ai-error" role="alert">
          {error}
        </div>
      )}

      {answer && (
        <div className="ai-answer">
          <h3>✨ AI 回答</h3>
          <p className="ai-answer-text">{answer}</p>

          <div className="ai-sources">
            <h4>📚 參考課程資料</h4>

            {sources.length === 0 ? (
              <p className="ai-no-sources">
                沒有找到可顯示的參考資料。
              </p>
            ) : (
              sources.map((source, index) => {
                const isNote = source.source_type === 'note'
                const hasTime =
                  source.start !== null &&
                  source.start !== undefined &&
                  source.end !== null &&
                  source.end !== undefined

                return (
                  <article className="ai-source-card" key={index}>
                    <div className="ai-source-heading">
                      <strong>
                        {isNote
                          ? `📝 學習筆記 ${index + 1}`
                          : `🎬 影片字幕 ${index + 1}`}
                      </strong>

                      <span>
                        相關度：
                        {Math.round(
                          (Number(source.similarity) || 0) * 100
                        )}%
                      </span>
                    </div>

                    {source.video_title && (
                      <p>
                        **影片名稱：** {source.video_title}
                      </p>
                    )}

                    {source.video_id && (
                      <p>
                        <small>影片 ID：{source.video_id}</small>
                      </p>
                    )}

                    {isNote ? (
                      <p>
                        筆記片段：
                        {source.note_chunk_index || '未提供'}
                      </p>
                    ) : (
                      <p>
                        影片時間：
                        {hasTime
                          ? `${formatTime(source.start)} - ${formatTime(source.end)}`
                          : '未提供'}
                      </p>
                    )}

                    <p>{source.text}</p>
                  </article>
                )
              })
            )}
          </div>
        </div>
      )}

      <p className="ai-chat-notice">
        AI 僅根據目前選擇課程的字幕與已建立索引的學習筆記回答。
      </p>
    </section>
  )
}

export default AIChat
