import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/layout/Layout.jsx";
import AppShell from "./components/layout/AppShell.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import SignupPage from "./pages/SignupPage.jsx";
import LectureListPage from "./pages/LectureListPage.jsx";
import LectureLayout from "./pages/LectureLayout.jsx";
import TranscriptPage from "./pages/TranscriptPage.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import QuizPage from "./pages/QuizPage.jsx";
import NotesPage from "./pages/NotesPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

export default function App() {
  return (
    <Routes>
      {/* Marketing/auth: floating nav + footer */}
      <Route element={<Layout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Workspace: sidebar shell, no footer -- one ProtectedRoute guards
          the whole /app subtree instead of every route repeating it. */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<LectureListPage />} />
        <Route path="lectures/:lectureId" element={<LectureLayout />}>
          <Route index element={<Navigate to="transcript" replace />} />
          <Route path="transcript" element={<TranscriptPage />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="quiz" element={<QuizPage />} />
          <Route path="chat" element={<ChatPage />} />
          {/* An unknown tab (a mistyped /app/lectures/<id>/xyz) lands on the transcript. */}
          <Route path="*" element={<Navigate to="transcript" replace />} />
        </Route>
        <Route path="*" element={<NotFoundPage inApp />} />
      </Route>
    </Routes>
  );
}