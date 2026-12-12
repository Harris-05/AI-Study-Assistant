import { Link } from "react-router-dom";
import { EnvelopeSimple, LinkedinLogo } from "@phosphor-icons/react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div>
            <Link to="/" className="brand">
              <span className="brand-mark">LC</span>
              <span className="brand-name">Lecture Companion</span>
            </Link>
            <p className="footer-tagline">
              Turns lecture recordings in many languages into a clean transcript,
              a grounded chat, and revision quizzes.
            </p>
          </div>

          <div className="footer-links">
            <div className="footer-col">
              <div className="footer-col-title">Product</div>
              <a href="/#how-it-works">How it works</a>
              <a href="/#features">Features</a>
              <Link to="/app">Open app</Link>
            </div>
            <div className="footer-col">
              <div className="footer-col-title">Made by</div>
              <span className="footer-maker">Muhammad Harris Azhar</span>
              <a
                className="footer-contact"
                href="https://www.linkedin.com/in/harris-azhar"
                target="_blank"
                rel="noopener noreferrer"
              >
                <LinkedinLogo size={16} aria-hidden="true" />
                LinkedIn
              </a>
              <a className="footer-contact" href="mailto:harrisazhar2005@gmail.com">
                <EnvelopeSimple size={16} aria-hidden="true" />
                harrisazhar2005@gmail.com
              </a>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} AI Lecture Companion</span>
          <span>Built for students studying across languages</span>
        </div>
      </div>
    </footer>
  );
}
