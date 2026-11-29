import './WelcomePage.css'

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
          <article className="chapter-card chapter-card--live">
            <span className="chapter-badge">已開放</span>
            <h3>第一章</h3>
            <p>永續基本概念</p>
          </article>
          <article className="chapter-card">
            <span className="chapter-badge chapter-badge--soon">建置中</span>
            <h3>第二章</h3>
            <p>永續資訊揭露</p>
          </article>
          <article className="chapter-card">
            <span className="chapter-badge chapter-badge--soon">建置中</span>
            <h3>第三章</h3>
            <p>永續風險管理與治理</p>
          </article>
          <article className="chapter-card">
            <span className="chapter-badge chapter-badge--soon">建置中</span>
            <h3>第四章</h3>
            <p>永續金融</p>
          </article>
        </div>
      </section>
    </div>
  )
}

export default WelcomePage