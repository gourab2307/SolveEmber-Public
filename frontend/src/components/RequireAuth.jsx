import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const RequireAuth = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <div className="max-w-7xl mx-auto px-4 py-20 text-sm text-slate-400">Checking session...</div>;
  return isAuthenticated ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />;
};
