import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function FullScreenSpinner() {
  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Loader2 size={28} color="var(--accent)" style={{ animation: 'spin 1s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenSpinner />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, dbUser, loading, profileError, refreshProfile } = useAuth();
  const location = useLocation();

  if (loading) return <FullScreenSpinner />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;

  if (profileError) {
    return (
      <div className="page-wrap" style={{ minHeight: '75vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
        <div className="glass-card--static" style={{ maxWidth: 440, width: '100%', padding: '1.75rem', textAlign: 'center' }}>
          <ShieldAlert size={30} color="#f87171" style={{ margin: '0 auto 0.75rem' }} />
          <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text)' }}>
            Profile Verification Failed
          </h2>
          <p style={{ margin: '0 0 1.25rem', fontSize: '0.8rem', color: 'var(--text-mute)', lineHeight: 1.5 }}>
            {profileError}
          </p>
          <button type="button" onClick={() => refreshProfile()} className="btn-accent" style={{ width: '100%', justifyContent: 'center' }}>
            <RefreshCw size={14} /> Retry Profile Check
          </button>
        </div>
      </div>
    );
  }

  if (!dbUser || dbUser.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
