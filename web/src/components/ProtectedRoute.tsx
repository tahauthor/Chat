import React from "react";
import { Navigate } from "react-router-dom";

export function ProtectedRoute(props: { user: unknown; children: React.ReactNode }) {
  if (!props.user) return <Navigate to="/login" replace />;
  return <>{props.children}</>;
}

