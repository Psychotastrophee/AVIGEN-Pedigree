import { useQuery } from '@tanstack/react-query';
import { get, type AuthUser } from './api';

export const useCurrentUser = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () => get<{ user: AuthUser | null }>('/auth/me'),
    staleTime: 60_000,
    retry: 0,
  });
