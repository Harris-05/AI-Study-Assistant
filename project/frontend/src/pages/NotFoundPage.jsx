import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

/* Shown for any address the app does not have a page for. Signed-in people
   are pointed back at their lectures, everyone else at the home page. */
export default function NotFoundPage({ inApp = false }) {
  const { user } = useAuth();
  const toApp = inApp || Boolean(user);

  return (
    <main className={`notfound ${inApp ? "notfound-app" : ""}`}>
      <div className="notfound-inner">
        <span className="eyebrow">Error 404</span>
        <h1 className="notfound-title">We can't find that page</h1>
        <p className="notfound-text">
          The address may be mistyped, or the page may have moved. Nothing is wrong with your account.
        </p>
        <Link to={toApp ? "/app" : "/"} className="btn btn-lg">
          {toApp ? "Go to my lectures" : "Back to home"}
        </Link>
      </div>
    </main>
  );
}
