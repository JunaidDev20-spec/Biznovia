import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./lib/auth.tsx";
import { BusinessProvider } from "./lib/business-provider.tsx";
import { useAuth } from "./lib/useAuth.ts";
import { Layout } from "./components/Layout.tsx";
import { PublicLayout } from "./components/public/PublicLayout.tsx";
import { Spinner } from "./components/ui.tsx";
import Home from "./pages/home/Home.tsx";
import Login from "./pages/Login.tsx";
import TeacherDashboard from "./pages/teacher/Dashboard.tsx";
import Cohorts from "./pages/teacher/Cohorts.tsx";
import CohortDetail from "./pages/teacher/CohortDetail.tsx";
import Approvals from "./pages/teacher/Approvals.tsx";
import TeacherBusinessDetail from "./pages/teacher/BusinessDetail.tsx";
import StudentDashboard from "./pages/student/Dashboard.tsx";
import RegisterBusiness from "./pages/student/RegisterBusiness.tsx";
import Products from "./pages/student/Products.tsx";
import RecordSale from "./pages/student/RecordSale.tsx";
import RecordExpense from "./pages/student/RecordExpense.tsx";
import Financials from "./pages/student/Financials.tsx";
import Transactions from "./pages/student/Transactions.tsx";
import StudentReversalRequests from "./pages/student/ReversalRequests.tsx";
import TeacherReversalRequests from "./pages/teacher/ReversalRequests.tsx";
import TeacherPrograms from "./pages/teacher/Programs.tsx";
import TeacherIdeaSubmissions from "./pages/teacher/IdeaSubmissions.tsx";
import TeacherBusinessPlans from "./pages/teacher/BusinessPlans.tsx";
import AdminDashboard from "./pages/admin/Dashboard.tsx";
import AdminAcademicYears from "./pages/admin/AcademicYears.tsx";
import AdminPrograms from "./pages/admin/Programs.tsx";
import AdminProgramDetail from "./pages/admin/ProgramDetail.tsx";
import AdminProposals from "./pages/admin/Proposals.tsx";
import AdminConsent from "./pages/admin/Consent.tsx";
import StudentBusinessPlan from "./pages/student/BusinessPlan.tsx";
import StudentConsent from "./pages/student/Consent.tsx";
import TeacherStudents from "./pages/teacher/Students.tsx";
import RegisterStudent from "./pages/RegisterStudent.tsx";
import AdminTeachers from "./pages/admin/Teachers.tsx";
import ActivateTeacher from "./pages/ActivateTeacher.tsx";
import SuperAdmin from "./pages/SuperAdmin.tsx";
import StudentProfile from "./pages/student/Profile.tsx";
import ExplorePrograms from "./pages/student/ExplorePrograms.tsx";
import MyIdeas from "./pages/student/MyIdeas.tsx";
import StudentCohortsTeams from "./pages/student/CohortsTeams.tsx";
import { getRoleHome } from "./lib/routes.ts";

function ProtectedLayout() {
  const { user, loading } = useAuth();
  const rolePrefix = user?.role === "SUPER_ADMIN"
    ? "/super-admin"
    : user?.role === "ADMIN"
      ? "/admin"
      : user?.role === "TEACHER"
        ? "/teacher"
        : "/student";
  if (loading) return <Spinner className="min-h-screen" />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "STUDENT" && user.mustChangePassword && !window.location.pathname.startsWith("/student/profile")) {
    return <Navigate to="/student/profile" replace />;
  }
  if (!window.location.pathname.startsWith(rolePrefix)) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }
    return (
      <BusinessProvider>
        <Layout />
      </BusinessProvider>
    );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />
          </Route>
          <Route path="/login" element={<Login />} />
          <Route path="/register/student" element={<RegisterStudent />} />
          <Route path="/activate/teacher" element={<ActivateTeacher />} />
          <Route element={<ProtectedLayout />}>
            <Route path="/super-admin" element={<SuperAdmin />} />
            <Route path="/teacher" element={<TeacherDashboard />} />
            <Route path="/teacher/students" element={<TeacherStudents />} />
            <Route path="/teacher/cohorts" element={<Cohorts />} />
            <Route path="/teacher/cohorts/:id" element={<CohortDetail />} />
            <Route path="/teacher/approvals" element={<Approvals />} />
            <Route path="/teacher/reversal-requests" element={<TeacherReversalRequests />} />
            <Route path="/teacher/businesses/:id" element={<TeacherBusinessDetail />} />
            <Route path="/teacher/programs" element={<TeacherPrograms />} />
            <Route path="/teacher/ideas" element={<TeacherIdeaSubmissions />} />
            <Route path="/teacher/business-plans" element={<TeacherBusinessPlans />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/teachers" element={<AdminTeachers />} />
            <Route path="/admin/academic-years" element={<AdminAcademicYears />} />
            <Route path="/admin/programs" element={<AdminPrograms />} />
            <Route path="/admin/programs/:id" element={<AdminProgramDetail />} />
            <Route path="/admin/ideas" element={<TeacherIdeaSubmissions />} />
            <Route path="/admin/proposals" element={<AdminProposals />} />
            <Route path="/admin/consent" element={<AdminConsent />} />
            <Route path="/student" element={<StudentDashboard />} />
            <Route path="/student/programs" element={<ExplorePrograms />} />
            <Route path="/student/ideas" element={<MyIdeas />} />
            <Route path="/student/cohorts" element={<StudentCohortsTeams />} />
            <Route path="/student/register-business" element={<RegisterBusiness />} />
            <Route path="/student/products" element={<Products />} />
            <Route path="/student/sale" element={<RecordSale />} />
            <Route path="/student/expense" element={<RecordExpense />} />
            <Route path="/student/financials" element={<Financials />} />
            <Route path="/student/transactions" element={<Transactions />} />
            <Route path="/student/reversal-requests" element={<StudentReversalRequests />} />
            <Route path="/student/business-plan" element={<StudentBusinessPlan />} />
            <Route path="/student/consent" element={<StudentConsent />} />
            <Route path="/student/profile" element={<StudentProfile />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
