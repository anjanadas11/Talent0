import { create } from 'zustand';
import { UserDto, OrganizationDto } from '@talento/shared';
import { api } from '../services/api';

interface AuthState {
  user: UserDto | null;
  organization: OrganizationDto | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuth: (user: UserDto, org: OrganizationDto | null, token: string, refreshToken: string) => void;
  logout: () => void;
  fetchProfile: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => {
  const savedToken = localStorage.getItem('talento_token');
  const savedUser = localStorage.getItem('talento_user')
    ? JSON.parse(localStorage.getItem('talento_user') || 'null')
    : null;
  const savedOrg = localStorage.getItem('talento_org')
    ? JSON.parse(localStorage.getItem('talento_org') || 'null')
    : null;

  return {
    user: savedUser,
    organization: savedOrg,
    token: savedToken,
    isAuthenticated: Boolean(savedToken && savedUser),
    isLoading: false,

    setAuth: (user, org, token, refreshToken) => {
      localStorage.setItem('talento_token', token);
      localStorage.setItem('talento_refresh_token', refreshToken);
      localStorage.setItem('talento_user', JSON.stringify(user));
      if (org) localStorage.setItem('talento_org', JSON.stringify(org));

      set({
        user,
        organization: org,
        token,
        isAuthenticated: true,
      });
    },

    logout: () => {
      localStorage.removeItem('talento_token');
      localStorage.removeItem('talento_refresh_token');
      localStorage.removeItem('talento_user');
      localStorage.removeItem('talento_org');

      set({
        user: null,
        organization: null,
        token: null,
        isAuthenticated: false,
      });
    },

    fetchProfile: async () => {
      try {
        set({ isLoading: true });
        const res = await api.get('/auth/me');
        if (res?.data?.data?.user) {
          const { user, organization } = res.data.data;
          localStorage.setItem('talento_user', JSON.stringify(user));
          if (organization) localStorage.setItem('talento_org', JSON.stringify(organization));

          set({
            user,
            organization,
            isAuthenticated: true,
            isLoading: false,
          });
        }
      } catch {
        set({ isLoading: false });
      }
    },
  };
});
