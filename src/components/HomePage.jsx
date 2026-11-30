import { useEffect, useState } from 'react'
import {
  chapters,
  mixedPractice,
  resolveRangesForChapter,
  CHAPTER_RANDOM_COUNT,
} from '../data/questionStructure'
import './HomePage.css'

const MIXED_KEY = 'mixed'
const RANDOM_RANGE = {
  mode: 'random',
  label: `隨機 ${CHAPTER_RANDOM_COUNT} 題`,
  count: CHAPTER_RANDOM_COUNT,
}

function HomePage({ onStartQuiz, onBack }) {
  const [selectedChapter, setSelectedChapter] = useState(null)
  const [ranges, setRanges] = useState([])
  const [rangeLoading, setRangeLoading] = useState(false)
  const [questionCount, setQuestionCount] = useState(null)
  const [selectedRange, setSelectedRange] = useState(null)

  const isMixed = selectedChapter === MIXED_KEY
  const isRandom = selectedRange?.mode === 'random'

  useEffect(() => {
    if (!selectedChapter || selectedChapter === MIXED_KEY) {
      setRanges([])
      setQuestionCount(null)
      setSelectedRange(null)
      setRangeLoading(false)
      return
    }

    let cancelled = false
    setRangeLoading(true)
    setSelectedRange(null)

    resolveRangesForChapter(selectedChapter).then(({ ranges: r, count }) => {
      if (cancelled) return
      setRanges(r)
      setQuestionCount(count)
      setRangeLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [selectedChapter])

  const handleStart = () => {
    if (isMixed) {
      onStartQuiz({
        mode: 'mixed',
        category: mixedPractice.title,
        type: '選擇題',
        region: '',
        range: { label: `${mixedPractice.total} 題綜合` },
      })
      return
    }
    if (!selectedChapter || !selectedRange) return
    if (isRandom) {
      onStartQuiz({
        mode: 'random',
        category: selectedChapter,
        type: '選擇題',
        region: '',
        range: { label: selectedRange.label },
        sampleCount: selectedRange.count,
      })
      return
    }
    onStartQuiz({
      category: selectedChapter,
      type: '選擇題',
      region: '',
      range: selectedRange,
    })
  }

  const noQuestions = selectedChapter && !isMixed && !rangeLoading && ranges.length === 0
  const canStart = isMixed || (selectedChapter && selectedRange)

  return (
    <div className="home-page">
      <header className="home-header">
        {onBack && (
          <button type="button" className="back-button" onClick={onBack}>
            ← 返回首頁
          </button>
        )}
        <h1>題庫練習</h1>
        <p>選擇章節與題目範圍後開始測驗，或進行綜合練習</p>
      </header>

      <div className="selection-container">
        <div className="selection-step">
          <h2>一、選擇章節</h2>
          <div className="button-group">
            {chapters.map((ch) => (
              <button
                key={ch.key}
                type="button"
                className={`selection-button ${selectedChapter === ch.title ? 'active' : ''} ${
                  !ch.hasQuestions ? 'disabled' : ''
                }`}
                onClick={() => ch.hasQuestions && setSelectedChapter(ch.title)}
                disabled={!ch.hasQuestions}
              >
                {ch.title}
                {!ch.hasQuestions ? '（待上架）' : ''}
              </button>
            ))}
            <button
              type="button"
              className={`selection-button selection-button--mixed ${isMixed ? 'active' : ''}`}
              onClick={() => setSelectedChapter(MIXED_KEY)}
            >
              {mixedPractice.title}
            </button>
          </div>
        </div>

        {isMixed && (
          <div className="selection-step">
            <h2>二、綜合練習說明</h2>
            <p className="range-hint">
              共 {mixedPractice.total} 題，各章隨機抽題後打亂順序：
            </p>
            <ul className="mixed-summary">
              {mixedPractice.samples.map(({ chapterKey, count }) => {
                const ch = chapters.find((c) => c.key === chapterKey)
                return (
                  <li key={chapterKey}>
                    {ch?.title ?? chapterKey}：{count} 題
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {selectedChapter && !isMixed && (
          <div className="selection-step">
            <h2>二、選擇題目範圍（50 題題組）</h2>
            {rangeLoading && <p className="range-hint">載入題庫資訊中…</p>}
            {noQuestions && (
              <p className="empty-chapter" role="status">
                尚無題目，題庫建置中。
              </p>
            )}
            {!rangeLoading && ranges.length > 0 && (
              <>
                {questionCount != null && (
                  <p className="range-hint">本章共 {questionCount} 題（選擇題）</p>
                )}
                <div className="button-group range-group">
                  <button
                    type="button"
                    className={`selection-button range-button selection-button--mixed ${
                      isRandom ? 'active' : ''
                    }`}
                    onClick={() => setSelectedRange(RANDOM_RANGE)}
                  >
                    {RANDOM_RANGE.label}
                  </button>
                  {ranges.map((range) => (
                    <button
                      key={`${range.start}-${range.end}`}
                      type="button"
                      className={`selection-button range-button ${
                        selectedRange === range ? 'active' : ''
                      }`}
                      onClick={() => setSelectedRange(range)}
                    >
                      {range.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {canStart && (
          <div className="start-section">
            <button type="button" className="start-button" onClick={handleStart}>
              開始練習
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default HomePage
