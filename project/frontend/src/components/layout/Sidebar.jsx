import { useMemo, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { MagnifyingGlass, Plus, SidebarSimple, SignOut, WarningCircle } from "@phosphor-icons/react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useLectures } from "../../context/LecturesContext.jsx";
import { groupByDate } from "../../utils/lectureFormat.js";

/* Desktop: a fixed-width column that collapses to a narrow rail.
   Mobile (<901px): hidden, opened as an off-canvas drawer from the menu
   button in AppShell. Both render the same body; CSS decides which one
   is visible at a given width. */
export default function Sidebar({ mobileOpen, onCloseMobile }) {
  const [collapsed, setCollapsed] = useState(false);
  const [query, setQuery] = useState("");
  const { lectures } = useLectures();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const groups = useMemo(() => {
    if (!lectures) return null;
    const q = query.trim().toLowerCase();
    const matches = q
      ? lectures.filter((l) => [l.title, l.course, l.instructor].filter(Boolean).join(" ").toLowerCase().includes(q))
      : lectures;
    return groupByDate(matches);
  }, [lectures, query]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const handleNewLecture = () => {
    onCloseMobile();
    navigate("/app", { state: { openUpload: true } });
  };

  const bodyProps = {
    query,
    setQuery,
    groups,
    user,
    onNewLecture: handleNewLecture,
    onSignOut: handleSignOut,
    onNavigate: onCloseMobile,
  };

  return (
    <>
      <aside className={`app-sidebar ${collapsed ? "collapsed" : ""}`}>
        <SidebarBody {...bodyProps} collapsed={collapsed} setCollapsed={setCollapsed} />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="sidebar-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onCloseMobile}
            />
            <motion.aside
              className="app-sidebar app-sidebar-drawer"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              <SidebarBody {...bodyProps} collapsed={false} isDrawer />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function SidebarBody({ collapsed, setCollapsed, query, setQuery, groups, user, onNewLecture, onSignOut, onNavigate, isDrawer }) {
  const email = user?.email || "";
  const empty = groups !== null && groups.length === 0;

  return (
    <>
      <div className="sidebar-top">
        <Link to="/" className="sidebar-brand" aria-label="Lecture Companion home" title="Home">
          <span className="brand-mark">LC</span>
        </Link>
        {!isDrawer && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <SidebarSimple />
          </button>
        )}
      </div>

      <div className="sidebar-actions">
        <button type="button" className="sidebar-row" onClick={onNewLecture} title="New lecture">
          <Plus />
          {!collapsed && <span>New lecture</span>}
        </button>

        {!collapsed && (
          <label className="sidebar-row sidebar-search">
            <MagnifyingGlass />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search lectures"
              aria-label="Search lectures"
            />
          </label>
        )}
      </div>

      {!collapsed && (
        <nav className="sidebar-list" aria-label="Lectures">
          {groups === null && (
            <div className="sidebar-skeletons" aria-hidden="true">
              {[70, 55, 80, 45].map((w, i) => (
                <span key={i} className="skeleton" style={{ width: `${w}%` }} />
              ))}
            </div>
          )}

          {empty && <p className="sidebar-empty">{query ? "No lectures match." : "Your lectures will appear here."}</p>}

          {groups?.map((group) => (
            <section key={group.label} className="sidebar-group">
              <h2 className="sidebar-group-label">{group.label}</h2>
              {group.items.map((l) => (
                <NavLink
                  key={l.lecture_id}
                  to={`/app/lectures/${l.lecture_id}`}
                  className={({ isActive }) => `sidebar-lecture ${isActive ? "active" : ""}`}
                  onClick={onNavigate}
                  title={[l.title, l.course].filter(Boolean).join(" - ")}
                >
                  <span className="sidebar-lecture-title">{l.title}</span>
                  <StatusMark status={l.status} />
                </NavLink>
              ))}
            </section>
          ))}
        </nav>
      )}

      <div className="sidebar-bottom">
        <div className="sidebar-user" title={email}>
          <span className="sidebar-user-avatar">{(email || "?")[0].toUpperCase()}</span>
          {!collapsed && <span className="sidebar-user-email">{email}</span>}
        </div>
        {!collapsed && (
          <button type="button" className="icon-btn" onClick={onSignOut} aria-label="Sign out" title="Sign out">
            <SignOut />
          </button>
        )}
      </div>
    </>
  );
}

/* Completed lectures stay quiet. Only lectures that are still working or
   have failed get a mark. */
function StatusMark({ status }) {
  if (status === "processing" || status === "pending") {
    return <span className="mini-spinner" role="img" aria-label="Processing" />;
  }
  if (status === "failed") {
    return <WarningCircle size={15} className="sidebar-lecture-failed" aria-label="Processing failed" />;
  }
  return null;
}
