import './QuizResult.css'

function QuizResult({ questions, answers, quizConfig, onBack, onRetry, onRetryWrongQuestions }) {
  const correctCount = questions.filter((q) => answers[q.id] === q.correctAnswer).length
  const totalCount = questions.length
  const score = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0
  const wrongQuestions = questions.filter((q) => answers[q.id] !== q.correctAnswer)

  const scoreTier = score >= 80 ? 'high' : score >= 60 ? 'mid' : 'low'

  return (
    <div className="result-page">
      <div className="result-container">
        <header className="result-header">
          <h1>測驗結果</h1>
          <p>
            {quizConfig.category} · {quizConfig.range.label}
          </p>
        </header>

        <div className={`score-section score-section--${scoreTier}`}>
          <div className="score-circle">
            <span className="score-number">{score}</span>
            <span className="score-label">分</span>
          </div>
          <p className="score-detail">
            答對 {correctCount} 題 / 共 {totalCount} 題
          </p>
        </div>

        {wrongQuestions.length > 0 ? (
          <div className="answer-review">
            <h3>錯誤題目（共 {wrongQuestions.length} 題）</h3>
            <ul className="review-list">
              {wrongQuestions.map((question) => {
                const userAnswer = answers[question.id]
                const order = questions.findIndex((q) => q.id === question.id) + 1
                return (
                  <li key={question.id} className="review-item">
                    <p className="review-title">
                      第 {order} 題（
                      {question.chapterTitle ? `${question.chapterTitle} · ` : ''}
                      題號 {question.sourceId ?? question.id}）
                    </p>
                    <p className="review-question">{question.question}</p>
                    <p className="review-line review-line--wrong">
                      您的答案：
                      {userAnswer !== undefined
                        ? `${String.fromCharCode(65 + userAnswer)}. ${question.options[userAnswer]}`
                        : '未作答'}
                    </p>
                    <p className="review-line review-line--correct">
                      正確答案：
                      {String.fromCharCode(65 + question.correctAnswer)}.{' '}
                      {question.options[question.correctAnswer]}
                    </p>
                    {question.explanation && (
                      <p className="review-explanation">{question.explanation}</p>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ) : (
          <div className="perfect-score">
            <h3>全部答對！</h3>
            <p>您完成了本題組的所有題目。</p>
          </div>
        )}

        <div className="result-actions">
          {wrongQuestions.length > 0 && (
            <button
              type="button"
              className="action-button action-button--secondary"
              onClick={onRetryWrongQuestions}
            >
              錯題再練
            </button>
          )}
          <button type="button" className="action-button action-button--secondary" onClick={onRetry}>
            重新測驗
          </button>
          <button type="button" className="action-button action-button--primary" onClick={onBack}>
            返回練習首頁
          </button>
        </div>
      </div>
    </div>
  )
}

export default QuizResult