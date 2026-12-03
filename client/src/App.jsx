import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import LandingPage from './pages/public/LandingPage.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import RegisterPage from './pages/auth/RegisterPage.jsx';
import ActivateAccountPage from './pages/auth/ActivateAccountPage.jsx';
import PatientPortal from './pages/patient/PatientPortal.jsx';
import DoctorPortal from './pages/doctor/DoctorPortal.jsx';
import HospitalPortal from './pages/hospital/HospitalPortal.jsx';
import SuperadminPortal from './pages/superadmin/SuperadminPortal.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/activate" element={<ActivateAccountPage />} />

          <Route
            path="/patient/*"
            element={
              <ProtectedRoute allowedRoles={['PATIENT']}>
                <PatientPortal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/*"
            element={
              <ProtectedRoute allowedRoles={['DOCTOR']}>
                <DoctorPortal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/hospital/*"
            element={
              <ProtectedRoute allowedRoles={['HOSPITAL_ADMIN']}>
                <HospitalPortal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/superadmin/*"
            element={
              <ProtectedRoute allowedRoles={['SUPERADMIN']}>
                <SuperadminPortal />
              </ProtectedRoute>
            }
          />
          <Route path="/admin" element={<Navigate to="/superadmin" replace />} />
          <Route path="/admin/*" element={<Navigate to="/superadmin" replace />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
