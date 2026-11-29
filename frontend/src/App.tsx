import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Login } from './pages/auth/Login';
import { Register } from './pages/auth/Register';
import { AdminLayout } from './components/layout/AdminLayout';
import { Overview } from './pages/admin/Overview';
import { Assessments } from './pages/admin/Assessments';
import { AssessmentCreate } from './pages/admin/AssessmentCreate';
import { AssessmentDetail } from './pages/admin/AssessmentDetail';
import { Candidates } from './pages/admin/Candidates';
import { QuestionBank } from './pages/admin/QuestionBank';
import { RoundProgressionManagement } from './pages/admin/RoundProgressionManagement';
import { CandidateIntelligenceProfile } from './pages/admin/CandidateIntelligenceProfile';
import { CandidateInvitationGate } from './pages/candidate/CandidateInvitationGate';
import { CandidateInterviewWorkspace } from './pages/candidate/CandidateInterviewWorkspace';
import { Settings } from './pages/admin/Settings';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { UserRole } from '@talento/shared';

export const App: React.FC = () => {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        {/* Public Authentication Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Public Candidate Invitation Gate & Studio Workspace */}
        <Route path="/invite" element={<CandidateInvitationGate />} />
        <Route path="/invite/:token" element={<CandidateInvitationGate />} />
        <Route path="/workspace/:sessionId" element={<CandidateInterviewWorkspace />} />
        <Route path="/workspace" element={<CandidateInterviewWorkspace />} />

        {/* Protected Admin & Recruiter Portal */}
        <Route element={<ProtectedRoute allowedRoles={[UserRole.ADMIN, UserRole.RECRUITER]} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Overview />} />
            <Route path="assessments" element={<Assessments />} />
            <Route path="assessments/new" element={<AssessmentCreate />} />
            <Route path="assessments/:id" element={<AssessmentDetail />} />
            <Route path="candidates" element={<Candidates />} />
            <Route path="candidates/:attemptId/intelligence" element={<CandidateIntelligenceProfile />} />
            <Route path="evaluations/:attemptId" element={<CandidateIntelligenceProfile />} />
            <Route path="interviews" element={<RoundProgressionManagement />} />
            <Route path="progression" element={<RoundProgressionManagement />} />
            <Route path="question-bank" element={<QuestionBank />} />
            <Route path="evaluations" element={<Overview />} />
            <Route path="proctoring" element={<Overview />} />
            <Route path="analytics" element={<Overview />} />
            <Route path="users" element={<Overview />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
