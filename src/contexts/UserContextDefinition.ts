import { createContext } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Profile } from '../types/database';

export interface UserContextType {
    session: Session | null;
    user: Profile | null; // The currently active profile (Child or Parent)
    familyName: string | null; // Family name for the authenticated session
    loading: boolean;
    setUser: (user: Profile | null) => void;
    registerUser: (userData: Omit<Profile, 'id' | 'created_at' | 'family_id'>) => Promise<void>;
    /** visit：參觀（只能看不能動）；pinVerified：剛輸對這個孩子的密碼 */
    loginAsChild: (childId: string, options?: { visit?: boolean; pinVerified?: boolean }) => Promise<void>;
    /** 正在參觀別的孩子的家 */
    visiting: boolean;
    loginAsParent: (pin?: string) => Promise<void>;
    /** 家長還沒設定 PIN：進家長模式後先強制設定 */
    parentNeedsPinSetup: boolean;
    /** 設定或更改家長 PIN（存在伺服器上，只存雜湊） */
    changeParentPin: (pin: string) => Promise<void>;
    logout: () => Promise<void>;
    exitProfile: () => void;
    lockParent: () => void;
}

export const UserContext = createContext<UserContextType | undefined>(undefined);
