import { createContext, useContext, useState, useCallback } from 'react';
import axiosClient, { setAuthToken } from '../api/axiosClient.js';

const AuthContext = createContext(null);

function makeSessionId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [sessionId] = useState(() => makeSessionId());

  const loadFavorites = useCallback(async () => {
    try {
      const { data } = await axiosClient.get('/api/favorites');
      setFavoriteIds(Array.isArray(data.movieIds) ? data.movieIds : []);
    } catch {
      setFavoriteIds([]);
    }
  }, []);

  const establishSession = useCallback(
    async (token, nextUser) => {
      setAuthToken(token);
      setUser(nextUser);
      await loadFavorites();
    },
    [loadFavorites]
  );

  const logout = useCallback(async () => {
    try {
      await axiosClient.post('/api/auth/logout');
    } catch {
      // Ignore network errors during sign out
    }
    setAuthToken(null);
    setUser(null);
    setFavoriteIds([]);
  }, []);

  const toggleFavorite = useCallback(
    async (movieId) => {
      if (!user) return { requiresAuth: true };
      const { data } = await axiosClient.post('/api/favorites/toggle', { movieId });
      setFavoriteIds(Array.isArray(data.movieIds) ? data.movieIds : []);
      return { requiresAuth: false, isFavorite: Boolean(data.isFavorite) };
    },
    [user]
  );

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        favoriteIds,
        sessionId,
        establishSession,
        logout,
        toggleFavorite,
        updateUser,
        loadFavorites,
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
