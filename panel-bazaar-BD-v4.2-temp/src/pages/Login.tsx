/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN Login — cinematic dark glass card, floating labels
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { isValidNormalizedEmail, normalizeGmailInput } from '../lib/email';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Loader2, ArrowRight, Layers } from 'lucide-react';

export default function Login() {
  const { user, loading } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const from = location.state?.from?.pathname || '/';
  const showGmailSuffix = email.trim().length > 0 && !email.includes('@');
  const resolvedEmailPreview = normalizeGmailInput(email);

  useEffect(() => {
    if (!loading && user) navigate(from, { replace: true });
  }, [user, loading, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = normalizeGmailInput(email);
    if (!normalizedEmail || !password) {
      setErrorMessage('Please enter both your email (or Gmail username) and password.');
      return;
    }
    if (!isValidNormalizedEmail(normalizedEmail)) {
      setErrorMessage('Please enter a valid Gmail username or full email address.');
      return;
    }
    setErrorMessage('');
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) throw error;
      showSuccess('Successfully logged in! Welcome back.');
      navigate(from, { replace: true });
    } catch (err: any) {
      console.error('Login error:', err);
      setErrorMessage(err.message || 'Failed to sign in. Please verify your email and password.');
      showError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-enter" style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '5rem 1rem 2rem',
    }}>
      <div style={{ width: '100%', maxWidth: 420 }}>

        {/* Brand mark */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: 56, height: 56,
            background: 'var(--accent-s)',
            border: '1px solid var(--accent-g)',
            borderRadius: 16,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 40px var(--accent-s)',
            marginBottom: '1.25rem',
          }}>
            <Layers size={24} color="var(--accent)" strokeWidth={1.6} />
          </div>
          <h1 style={{
            fontFamily: 'var(--font-serif)',
            fontStyle: 'italic',
            fontSize: '1.75rem',
            fontWeight: 700,
            color: 'var(--text)',
            margin: 0,
            letterSpacing: '-0.02em',
          }}>
            Welcome back
          </h1>
          <p style={{ color: 'var(--text-mute)', fontSize: '0.875rem', marginTop: '0.4rem' }}>
            Sign in to your Panel Bazaar BD account
          </p>
        </div>

        {/* Glass card */}
        <div className="glass-card--static" style={{ padding: '2rem' }}>

          {errorMessage && (
            <div style={{
              padding: '0.75rem 1rem',
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.2)',
              borderRadius: 12,
              fontSize: '0.8rem',
              color: '#f87171',
              marginBottom: '1.5rem',
            }}>
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

            {/* Email or Gmail username field */}
            <div>
              <div className="lumen-field">
                <input
                  type="text"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  id="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="lumen-input"
                  style={showGmailSuffix ? { paddingRight: '6.8rem' } : undefined}
                  placeholder="email"
                  autoComplete="email"
                />
                <label htmlFor="email" className="lumen-label">Gmail username or email</label>
                {showGmailSuffix && (
                  <button
                    type="button"
                    onClick={() => setEmail(prev => `${prev.trim()}@gmail.com`)}
                    title="Auto-complete @gmail.com"
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      padding: '0.25rem 0.55rem',
                      borderRadius: 8,
                      background: 'var(--accent-s)',
                      border: '1px solid var(--accent-g)',
                      color: 'var(--accent)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    @gmail.com
                  </button>
                )}
              </div>
              <div style={{
                marginTop: '0.35rem',
                paddingLeft: '0.25rem',
                fontSize: '0.68rem',
                color: showGmailSuffix ? 'var(--accent)' : 'var(--text-faint)',
                fontFamily: 'var(--font-mono)',
              }}>
                {showGmailSuffix
                  ? `Signing in as ${resolvedEmailPreview}`
                  : 'Username only auto-adds @gmail.com, or type any full email'}
              </div>
            </div>

            {/* Password field */}
            <div className="lumen-field">
              <input
                type="password"
                id="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="lumen-input"
                placeholder="password"
                autoComplete="current-password"
              />
              <label htmlFor="password" className="lumen-label">Password</label>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
              style={{ width: '100%', marginTop: '0.5rem', opacity: submitting ? 0.7 : 1 }}
            >
              {submitting ? (
                <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Signing in…</>
              ) : (
                <>Sign In <ArrowRight size={15} /></>
              )}
              <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            </button>
          </form>

          <hr className="lumen-divider" />

          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-mute)' }}>New to Panel Bazaar BD? </span>
            <Link to="/register" style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
              Create account <ArrowRight size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />
            </Link>
          </div>
        </div>

        {/* Decorative lines */}
        <p style={{ textAlign: 'center', fontSize: '0.65rem', color: 'var(--text-faint)', marginTop: '1.5rem', letterSpacing: '0.05em' }}>
          PANEL BAZAAR BD · SECURE LOGIN · LUMEN
        </p>
      </div>
    </div>
  );
}
