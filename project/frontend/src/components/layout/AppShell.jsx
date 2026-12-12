import { useState } from "react";
import { Outlet } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { IconContext, List } from "@phosphor-icons/react";
import { LecturesProvider } from "../../context/LecturesContext.jsx";
import Sidebar from "./Sidebar.jsx";

/* Workspace chrome for everything under /app: a persistent sidebar of
   lectures and the main pane. Icons share one size and weight, and motion
   follows the visitor's reduced-motion setting. */
export default function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <LecturesProvider>
      <MotionConfig reducedMotion="user">
        <IconContext.Provider value={{ size: 18, weight: "regular" }}>
          <div className="app-shell">
            <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

            <main className="workspace">
              <button
                type="button"
                className="workspace-menu-btn"
                aria-label="Open lecture list"
                onClick={() => setMobileOpen(true)}
              >
                <List />
              </button>
              <Outlet />
            </main>
          </div>
        </IconContext.Provider>
      </MotionConfig>
    </LecturesProvider>
  );
}
