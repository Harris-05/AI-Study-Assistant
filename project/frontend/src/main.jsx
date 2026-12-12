import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import "@fontsource-variable/noto-nastaliq-urdu";
import "@fontsource/amiri-quran";
import "./index.css";
import "./workspace.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
      {/* Page views and visitors, cookieless. Only reports when served from Vercel. */}
      <Analytics />
    </BrowserRouter>
  </React.StrictMode>
);