import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { getProfile, type StoredProfile } from '@/lib/db';

interface ProfileState {
  profile: StoredProfile | null;
  loaded: boolean;
  refresh: () => Promise<void>;
}

const ProfileContext = createContext<ProfileState>({ profile: null, loaded: false, refresh: async () => {} });

export function ProfileProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [profile, setProfile] = useState<StoredProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    setProfile(await getProfile(db));
    setLoaded(true);
  }, [db]);

  useEffect(() => {
    let active = true;
    getProfile(db).then((p) => {
      if (!active) return;
      setProfile(p);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [db]);

  return <ProfileContext.Provider value={{ profile, loaded, refresh }}>{children}</ProfileContext.Provider>;
}

export const useProfile = () => useContext(ProfileContext);
