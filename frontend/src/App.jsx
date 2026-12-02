import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import Landing from './pages/Landing';
import Login from './pages/Login';
import LoginChooser from './pages/LoginChooser';
import AccessDenied from './components/AccessDenied';
import Register from './pages/Register';
import NotFound from './pages/NotFound';
import AppointmentsPage from './pages/shared/AppointmentsPage';
import PrescriptionsPage from './pages/shared/PrescriptionsPage';
import StudentDashboard from './pages/student/StudentDashboard';
import MyProfile from './pages/student/MyProfile';
import MyHealthRecord from './pages/student/MyHealthRecord';
import Vaccinations from './pages/student/Vaccinations';
import DoctorDashboard from './pages/doctor/DoctorDashboard';
import AssignedStudents from './pages/doctor/AssignedStudents';
import StudentHealthRecord from './pages/doctor/StudentHealthRecord';
import AddMedicalRecord from './pages/doctor/AddMedicalRecord';
import AdminDashboard from './pages/admin/AdminDashboard';
import UserManagement from './pages/admin/UserManagement';
import StudentManagement from './pages/admin/StudentManagement';
import DoctorManagement from './pages/admin/DoctorManagement';
import Assignments from './pages/admin/Assignments';
import SystemOverview from './pages/admin/SystemOverview';
import SecurityDashboard from './pages/admin/SecurityDashboard';
import AuditLogs from './pages/admin/AuditLogs';
import DemoMode from './pages/admin/DemoMode';
import EmergencyAccess from './pages/doctor/EmergencyAccess';
import EmergencyRecord from './pages/doctor/EmergencyRecord';

const guard = (role) => (
  <ProtectedRoute roles={[role]}>
    <DashboardLayout />
  </ProtectedRoute>
);

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<LoginChooser />} />
      <Route path="/login/:portal" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/access-denied" element={<AccessDenied />} />

      <Route path="/student" element={guard('student')}>
        <Route index element={<StudentDashboard />} />
        <Route path="profile" element={<MyProfile />} />
        <Route path="health-record" element={<MyHealthRecord />} />
        <Route path="prescriptions" element={<PrescriptionsPage role="student" />} />
        <Route path="vaccinations" element={<Vaccinations />} />
        <Route path="appointments" element={<AppointmentsPage role="student" />} />
      </Route>

      <Route path="/doctor" element={guard('doctor')}>
        <Route index element={<DoctorDashboard />} />
        <Route path="students" element={<AssignedStudents />} />
        <Route path="students/:studentId" element={<StudentHealthRecord />} />
        <Route path="students/:studentId/add-record" element={<AddMedicalRecord />} />
        <Route path="prescriptions" element={<PrescriptionsPage role="doctor" />} />
        <Route path="emergency" element={<EmergencyAccess />} />
        <Route path="emergency/:studentId" element={<EmergencyRecord />} />
        <Route path="appointments" element={<AppointmentsPage role="doctor" />} />
      </Route>

      <Route path="/admin" element={guard('admin')}>
        <Route index element={<AdminDashboard />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="students" element={<StudentManagement />} />
        <Route path="doctors" element={<DoctorManagement />} />
        <Route path="assignments" element={<Assignments />} />
        <Route path="overview" element={<SystemOverview />} />
        <Route path="security" element={<SecurityDashboard />} />
        <Route path="audit" element={<AuditLogs />} />
        <Route path="demo" element={<DemoMode />} />
      </Route>

      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
