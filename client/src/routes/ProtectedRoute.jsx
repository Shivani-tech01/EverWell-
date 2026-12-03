import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, getHomePathForRole } from '../context/AuthContext.jsx';
import { LoadingSpinner } from '../components/common/UIPrimitives.jsx';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <LoadingSpinner label="Verifying your Everwell session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return children;
}
