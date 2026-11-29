import { useEffect, useState } from 'react'
import { chapters, resolveRangesForChapter } from '../data/questionStructure'
import './HomePage.css'

function HomePage({ onStartQuiz, onBack }) {
  const [selectedChapter, setSelectedChapter] = useState(null)
  const [ranges, setRanges] = useState([])
  const [rangeLoading, setRangeLoading] = useState(false)
  const [questionCount, setQuestionCount] = useState(null)
  const [selectedRange, setSelectedRange] = useState(null)

  useEffect(() => {
    if (!selectedChapter) {
      setRanges([])
      setQuestionCount(null)
      setSelectedRange(null)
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
    if (!selectedChapter || !selectedRange) return
    onStartQuiz({
      category: selectedChapter,
      type: '選擇題',
      region: '',
      range: selectedRange,
    })
  }

  const noQuestions = selectedChapter && !rangeLoading && ranges.length === 0

  return (
    <div className="home-page">
      <header className="home-header">
        {onBack && (
          <button type="button" className="back-button" onClick={onBack}>
            ← 返回首頁
          </button>
        )}
        <h1>題庫練習</h1>
        <p>選擇章節與題目範圍後開始測驗</p>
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
          </div>
        </div>

        {selectedChapter && (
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

        {selectedChapter && selectedRange && (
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