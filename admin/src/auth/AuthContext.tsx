import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest } from "../api/client";
import { tokenStore } from "../api/token";
import type { AuthResponse, User } from "../api/types";

interface AuthContextValue {
  user: User | null;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setSessionNotice(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setSessionNotice("登录已过期，请重新登录后继续。");
      queryClient.clear();
    };
    window.addEventListener("xiaoman:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("xiaoman:unauthorized", handleUnauthorized);
  }, [queryClient]);

  const login = useCallback(async (username: string, password: string) => {
    const auth = await apiRequest<AuthResponse>("/admin/auth/login", {
      method: "POST",
      body: { username, password },
    });
    tokenStore.set(auth.access_token);
    setUser(auth.user);
    setSessionNotice(null);
    return auth.user;
  }, []);

  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);

  const value = useMemo(
    () => ({ user, login, logout, sessionNotice, clearSessionNotice }),
    [user, login, logout, sessionNotice, clearSessionNotice],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
