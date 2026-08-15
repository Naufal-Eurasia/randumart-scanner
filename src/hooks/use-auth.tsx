import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile, Role } from '@/lib/types';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string, role: Role) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const sessionTimeout = useRef<number | null>(null);

  function scheduleSessionExpiry(currentSession: Session | null) {
    if (sessionTimeout.current) {
      window.clearTimeout(sessionTimeout.current);
      sessionTimeout.current = null;
    }

    if (!currentSession?.expires_at) return;

    const expiresAtMs = currentSession.expires_at * 1000;
    const remaining = expiresAtMs - Date.now();

    if (!isNaN(remaining) && remaining <= 0) {
      console.warn('Session expired, signing out...');
      signOut();
      return;
    }

    if (!isNaN(remaining) && remaining > 0) {
      sessionTimeout.current = window.setTimeout(() => {
        signOut();
      }, remaining);
    }
  }

  async function loadProfile(uid: string, userMeta?: { email?: string; full_name?: string; name?: string }) {
  const email = userMeta?.email ?? '';
  const full_name = userMeta?.full_name ?? userMeta?.name ?? (email ? email.split('@')[0] : 'User');
  const role: Role = 'scan';

  // Fallback Profile bawaan jika database mengalami kendala
  const fallbackProfile: Profile = {
    id: uid,
    email: email || 'user@randumart.com',
    full_name: full_name || 'Petugas Scan',
    role: role,
    created_at: new Date().toISOString(),
  };

  try {
    // 1. Cek berdasarkan ID
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, created_at')
      .eq('id', uid)
      .maybeSingle();

    if (error) {
      console.warn('Gagal query profiles dari Supabase, menggunakan fallback profile:', error.message);
      setProfile(fallbackProfile);
      return;
    }

    if (data) {
      setProfile(data as Profile);
      return;
    }

    // 2. Cek berdasarkan Email jika belum ada ID-nya
    if (email) {
      const { data: existingByEmail } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, created_at')
        .eq('email', email)
        .maybeSingle();

      if (existingByEmail) {
        setProfile(existingByEmail as Profile);
        return;
      }
    }

    // 3. Jika benar-benar user baru, coba buat baris di tabel profiles
    const { data: created, error: createdError } = await supabase
      .from('profiles')
      .insert({ id: uid, email, full_name, role })
      .select('id, email, full_name, role, created_at')
      .maybeSingle();

    if (createdError) {
      console.error('Gagal insert profile baru:', createdError.message);
      setProfile(fallbackProfile);
      return;
    }

    setProfile((created as Profile | null) ?? fallbackProfile);
  } catch (error) {
    console.error('Failed to load profile:', error);
    setProfile(fallbackProfile);
  }
}

 useEffect(() => {
    let mounted = true;

    // 1. Safety Guard Timeout:
    // Paksa hilangkan layar loading "Menyiapkan profil Anda..." maksimal setelah 2.5 detik
    // apapun yang terjadi dengan jaringan ke Supabase!
    const hardTimeout = setTimeout(() => {
      if (mounted) {
        console.warn('Auth initialization took too long, forcing loading to false.');
        setLoading(false);
      }
    }, 2500);

    const initAuth = async () => {
      try {
        const { data: { session: currentSession }, error } = await supabase.auth.getSession();
        
        if (error) throw error;
        if (!mounted) return;

        if (currentSession) {
          setSession(currentSession);
          // Selalu pastikan loadProfile tidak menggantung dengan trycatch bawaannya
          await loadProfile(currentSession.user.id, currentSession.user.user_metadata);
        }
      } catch (err) {
        console.error('Auth Init Error:', err);
      } finally {
        if (mounted) {
          setLoading(false);
          clearTimeout(hardTimeout);
        }
      }
    };

    initAuth();

    // 2. Listener Perubahan Auth State
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, sess) => {
      console.log('Auth Event:', event);
      if (!mounted) return;

      if (sess) {
        setSession(sess);
        scheduleSessionExpiry(sess);

        // Jangan await loadProfile di dalam listener jika event-nya TOKEN_REFRESHED
        // agar tidak bikin lag/freeze saat token diperbarui di background
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          void loadProfile(sess.user.id, sess.user.user_metadata);
        }
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
        setProfile(null);
      }

      setLoading(false);
    });

    return () => {
      mounted = false;
      clearTimeout(hardTimeout);
      if (sessionTimeout.current) window.clearTimeout(sessionTimeout.current);
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    scheduleSessionExpiry(data.session ?? null);
  }

  async function signUp(email: string, password: string, fullName: string, role: Role) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, role } },
    });
    if (error) throw error;
    if (data.session) {
      await loadProfile(data.session.user.id);
    }
  }

  async function signInWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw error;
  }

  async function signOut() {
    try {
      // Jalankan signOut dengan timeout max 2 detik
      // Agar jika WebSocket / Network macet, proses logout tidak ikut gantung
      const signOutPromise = supabase.auth.signOut();
      const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 2000));

      await Promise.race([signOutPromise, timeoutPromise]);
    } catch (err) {
      console.error('SignOut error, clearing state anyway:', err);
    } finally {
      // Wajib bersihkan state lokal dan batalkan timer
      if (sessionTimeout.current) window.clearTimeout(sessionTimeout.current);
      setProfile(null);
      setSession(null);
      
      // Bersihkan storage dan refresh ke halaman awal
      window.sessionStorage.clear();
      window.localStorage.clear();
      window.location.href = '/';
    }
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signUp, signInWithGoogle, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}