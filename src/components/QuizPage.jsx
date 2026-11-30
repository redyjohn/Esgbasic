import { useState, useEffect } from 'react'
import {
  loadQuestionBank,
  filterQuestionsByRange,
  shuffleQuestions,
  loadMixedPracticeQuestions,
  loadChapterRandomQuestions,
} from '../utils/questionLoader'
import { getQuestionBankPath, CHAPTER_RANDOM_COUNT } from '../data/questionStructure'
import QuizResult from './QuizResult'
import './QuizPage.css'

function QuizPage({ quizConfig, onBack }) {
  const [questions, setQuestions] = useState([])
  const [rangeQuestions, setRangeQuestions] = useState([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [revealed, setRevealed] = useState({})
  const [showResult, setShowResult] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function loadQuestions() {
      try {
        setLoading(true)
        setError(null)

        let pool
        if (quizConfig.mode === 'mixed') {
          pool = await loadMixedPracticeQuestions()
        } else if (quizConfig.mode === 'random') {
          pool = await loadChapterRandomQuestions(
            quizConfig.category,
            quizConfig.sampleCount ?? CHAPTER_RANDOM_COUNT
          )
        } else {
          const path = getQuestionBankPath(quizConfig.category)
          const questionBank = await loadQuestionBank(path)
          pool = filterQuestionsByRange(
            questionBank.questions,
            quizConfig.range.start,
            quizConfig.range.end
          )
        }

        if (!cancelled) {
          setRangeQuestions(pool)
          // mixed / random 已在抽題時洗牌；固定題組再洗一次順序
          setQuestions(
            quizConfig.mode === 'mixed' || quizConfig.mode === 'random'
              ? pool
              : shuffleQuestions(pool)
          )
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message)
          setLoading(false)
        }
      }
    }

    loadQuestions()
    return () => {
      cancelled = true
    }
  }, [quizConfig])

  const handleAnswerSelect = (questionId, answerIndex) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answerIndex }))
    setRevealed((prev) => ({ ...prev, [questionId]: true }))
  }

  const goToIndex = (index) => {
    setCurrentIndex(index)
  }

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      goToIndex(currentIndex + 1)
    } else {
      setShowResult(true)
    }
  }

  const handlePrevious = () => {
    if (currentIndex > 0) {
      goToIndex(currentIndex - 1)
    }
  }

  const handleFinish = () => {
    setShowResult(true)
  }

  if (loading) {
    return (
      <div className="quiz-page">
        <div className="quiz-state-panel">
          <div className="spinner" aria-hidden="true" />
          <p>載入題目中…</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="quiz-page">
        <div className="quiz-state-panel quiz-state-panel--error">
          <h2>載入錯誤</h2>
          <p>{error}</p>
          <button type="button" className="back-button" onClick={onBack}>
            返回練習首頁
          </button>
        </div>
      </div>
    )
  }

  if (showResult) {
    return (
      <QuizResult
        questions={questions}
        answers={answers}
        quizConfig={quizConfig}
        onBack={onBack}
        onRetry={() => {
          setQuestions(shuffleQuestions(rangeQuestions))
          setCurrentIndex(0)
          setAnswers({})
          setRevealed({})
          setShowResult(false)
        }}
        onRetryWrongQuestions={() => {
          const wrongQuestions = questions.filter((q) => answers[q.id] !== q.correctAnswer)
          setQuestions(shuffleQuestions(wrongQuestions))
          setCurrentIndex(0)
          setAnswers({})
          setRevealed({})
          setShowResult(false)
        }}
      />
    )
  }

  if (questions.length === 0) {
    return (
      <div className="quiz-page">
        <div className="quiz-state-panel">
          <h2>沒有題目</h2>
          <p>此範圍內沒有找到題目</p>
          <button type="button" className="back-button" onClick={onBack}>
            返回練習首頁
          </button>
        </div>
      </div>
    )
  }

  const currentQuestion = questions[currentIndex]
  const selectedAnswer = answers[currentQuestion.id]
  const isRevealed = revealed[currentQuestion.id]
  const isCorrect = selectedAnswer === currentQuestion.correctAnswer
  const displayId = currentQuestion.sourceId ?? currentQuestion.id

  return (
    <div className="quiz-page">
      <header className="quiz-header">
        <button type="button" className="back-button" onClick={onBack}>
          ← 返回
        </button>
        <div className="quiz-info">
          <h2>{quizConfig.category}</h2>
          <p className="quiz-meta">
            {quizConfig.range.label} · 第 {currentIndex + 1} / {questions.length} 題
            {currentQuestion.chapterTitle ? ` · ${currentQuestion.chapterTitle}` : ''}
          </p>
        </div>
        <div className="progress-bar" role="progressbar" aria-valuenow={currentIndex + 1} aria-valuemax={questions.length}>
          <div
            className="progress-fill"
            style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
          />
        </div>
      </header>

      <div className="question-card">
        <div className="question-number">題目 {displayId}</div>
        <h3 className="question-text">{currentQuestion.question}</h3>

        <div className="options-container">
          {currentQuestion.options.map((option, index) => {
            const isSelected = selectedAnswer === index
            const isCorrectOption = index === currentQuestion.correctAnswer
            let optionClass = 'option-button'
            if (isRevealed) {
              if (isCorrectOption) optionClass += ' option-correct'
              else if (isSelected) optionClass += ' option-wrong'
            } else if (isSelected) {
              optionClass += ' option-selected'
            }

            return (
              <button
                key={index}
                type="button"
                className={optionClass}
                onClick={() => handleAnswerSelect(currentQuestion.id, index)}
              >
                <span className="option-label">{String.fromCharCode(65 + index)}.</span>
                <span className="option-text">{option}</span>
                {isRevealed && isCorrectOption && (
                  <span className="option-mark" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {currentQuestion.needs_review && (
          <p className="review-flag" role="note">
            此題經 OCR 轉入，標有待核對
            {Array.isArray(currentQuestion.review_notes) && currentQuestion.review_notes.length > 0
              ? `：${currentQuestion.review_notes.join('；')}`
              : ''}
            。請對照原 PDF 確認題幹、選項與正解。
          </p>
        )}

        {isRevealed && (
          <div
            className={`answer-feedback ${isCorrect ? 'answer-feedback--correct' : 'answer-feedback--wrong'}`}
            role="status"
          >
            <p className="feedback-verdict">
              {currentQuestion.correct_answer_uncertain
                ? '正解尚待人工確認'
                : isCorrect
                  ? '答對了！'
                  : '答錯了'}
            </p>
            {currentQuestion.explanation && (
              <p className="feedback-explanation">{currentQuestion.explanation}</p>
            )}
          </div>
        )}
      </div>

      <div className="quiz-controls">
        <button type="button" className="nav-button" onClick={handlePrevious} disabled={currentIndex === 0}>
          上一題
        </button>
        {currentIndex === questions.length - 1 ? (
          <button
            type="button"
            className="nav-button nav-button--primary"
            onClick={handleFinish}
            disabled={selectedAnswer === undefined}
          >
            完成測驗
          </button>
        ) : (
          <button
            type="button"
            className="nav-button nav-button--primary"
            onClick={handleNext}
          >
            下一題
          </button>
        )}
      </div>
    </div>
  )
}

export default QuizPage