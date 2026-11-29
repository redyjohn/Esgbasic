import './Footer.css'

function Footer() {
  return (
    <footer className="app-footer">
      <p className="footer-credit">
        網站製作人{' '}
        <span className="footer-name">曾聖傑</span>
      </p>
      <a
        className="footer-social"
        href="https://www.instagram.com/redyjohn/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Instagram @redyjohn
      </a>
    </footer>
  )
}

export default Footer