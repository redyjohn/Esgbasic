import { chapters } from '../data/questionStructure'
import './WelcomePage.css'

function chapterShortName(title) {
  const match = title.match(/^(第.+章)\s*(.*)$/)
  if (!match) return { heading: title, desc: '' }
  return { heading: match[1], desc: match[2] }
}

function WelcomePage({ onNavigate }) {
  return (
    <div className="welcome-page">
      <section className="welcome-hero">
        <p className="welcome-eyebrow">ESG · Sustainable Finance</p>
        <h1 className="welcome-title">
          <span className="welcome-title-esg">ESG</span>
          永續發展基礎能力測驗
        </h1>
        <p className="welcome-lead">
          系統化練習永續基本概念、資訊揭露、風險管理與治理、永續金融四大章節選擇題，
          答題後即時解析，協助您備戰永續相關檢定與測驗。
        </p>
        <ul className="welcome-features">
          <li>僅選擇題，依章節與 50 題題組練習</li>
          <li>作答後顯示正誤與詳細解說</li>
          <li>手機、平板、桌機皆可使用</li>
        </ul>
        <button type="button" className="welcome-cta" onClick={() => onNavigate('practice')}>
          開始題庫練習
        </button>
      </section>

      <section className="welcome-chapters" aria-label="章節概覽">
        <h2>練習章節</h2>
        <div className="chapter-cards">
          {chapters.map((ch) => {
            const { heading, desc } = chapterShortName(ch.title)
            return (
              <article
                key={ch.key}
                className={`chapter-card ${ch.hasQuestions ? 'chapter-card--live' : ''}`}
              >
                <span
                  className={`chapter-badge ${ch.hasQuestions ? '' : 'chapter-badge--soon'}`}
                >
                  {ch.hasQuestions ? '已開放' : '建置中'}
                </span>
                <h3>{heading}</h3>
                <p>{desc}</p>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export default WelcomePage
