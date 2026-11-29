/**
 * @license SPDX-License-Identifier: Apache-2.0
 * AuthContext — profile-synchronized auth loading + LUMEN theme support
 */
import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { DbUser, SiteSettings } from '../types';

interface AuthContextType {
  user: (User & Partial<DbUser>) | null;
  dbUser: DbUser | null;
  session: Session | null;
  loading: boolean;
  profileError: string | null;
  balance: number;
  siteSettings: SiteSettings;
  refreshBalance: () => Promise<number>;
  refreshProfile: () => Promise<DbUser | null>;
  fetchSiteSettings: () => Promise<void>;
  updateProfileName: (name: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'Panel Bazaar BD',
  site_logo_url: '',
  primary_color: '#10b981',
};

/** Apply primary_color to CSS custom property --accent and derived vars */
function applyAccentColor(hex: string) {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
  const root = document.documentElement;
  root.style.setProperty('--accent', hex);
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  root.style.setProperty('--accent-s', `rgba(${r},${g},${b},0.12)`);
  root.style.setProperty('--accent-g', `rgba(${r},${g},${b},0.45)`);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<(User & Partial<DbUser>) | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);

  const fetchSiteSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('site_settings').select('key, value');
      if (!error && data && data.length > 0 && data[0].key) {
        const settings: Partial<SiteSettings> = {};
        data.forEach((row: any) => {
          if (row.key === 'site_name') settings.site_name = row.value;
          if (row.key === 'site_logo_url') settings.site_logo_url = row.value;
          if (row.key === 'primary_color') settings.primary_color = row.value;
        });
        const merged = {
          site_name: settings.site_name || DEFAULT_SETTINGS.site_name,
          site_logo_url: settings.site_logo_url || DEFAULT_SETTINGS.site_logo_url,
          primary_color: settings.primary_color || DEFAULT_SETTINGS.primary_color,
        };
        setSiteSettings(merged);
        applyAccentColor(merged.primary_color);
        return;
      }
      const { data: row } = await supabase.from('site_settings').select('*').eq('id', 1).single();
      if (row) {
        const merged = {
          site_name: row.site_name || DEFAULT_SETTINGS.site_name,
          site_logo_url: row.site_logo_url || DEFAULT_SETTINGS.site_logo_url,
          primary_color: row.primary_color || DEFAULT_SETTINGS.primary_color,
        };
        setSiteSettings(merged);
        applyAccentColor(merged.primary_color);
      }
    } catch (e) {
      console.warn('Failed to load site settings:', e);
    }
  }, []);

  const fetchDbUser = useCallback(async (userId: string): Promise<DbUser | null> => {
    try {
      setProfileError(null);
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        setDbUser(null);
        setProfileError('User profile row missing in public.users for this auth account.');
        return null;
      }

      const profile = data as DbUser;
      setDbUser(profile);
      setBalance(Number(profile.balance) || 0);
      return profile;
    } catch (e: any) {
      console.warn('Failed to load user profile:', e);
      setDbUser(null);
      setProfileError(e?.message || 'Failed to load user profile');
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<DbUser | null> => {
    if (!user?.id) return null;
    const profile = await fetchDbUser(user.id);
    setLoadedUserId(user.id);
    return profile;
  }, [user?.id, fetchDbUser]);

  const refreshBalance = useCallback(async (): Promise<number> => {
    if (!user) return 0;
    try {
      const { data, error } = await supabase.from('users').select('balance').eq('id', user.id).single();
      if (error) throw error;
      const fresh = Number(data?.balance) || 0;
      setBalance(fresh);
      return fresh;
    } catch {
      return balance;
    }
  }, [user, balance]);

  const updateProfileName = useCallback(async (name: string) => {
    if (!user) return;
    const { error } = await supabase.from('users').update({ display_name: name }).eq('id', user.id);
    if (error) throw error;
    setUser(prev => (prev ? { ...prev, display_name: name } : prev));
    setDbUser(prev => (prev ? { ...prev, display_name: name } : prev));
  }, [user]);

  useEffect(() => {
    fetchSiteSettings();

    const applySession = (nextSession: Session | null) => {
      setSession(nextSession);
      if (nextSession?.user) {
        setUser(nextSession.user as User & Partial<DbUser>);
      } else {
        setUser(null);
        setDbUser(null);
        setBalance(0);
        setLoadedUserId(null);
        setProfileError(null);
      }
      setSessionReady(true);
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      applySession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      applySession(nextSession);
    });

    return () => subscription.unsubscribe();
  }, [fetchSiteSettings]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      await fetchDbUser(user.id);
      if (!cancelled) {
        setLoadedUserId(user.id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, fetchDbUser]);

  const loading = !sessionReady || (Boolean(user?.id) && loadedUserId !== user?.id);

  return (
    <AuthContext.Provider
      value={{
        user,
        dbUser,
        session,
        loading,
        profileError,
        balance,
        siteSettings,
        refreshBalance,
        refreshProfile,
        fetchSiteSettings,
        updateProfileName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
