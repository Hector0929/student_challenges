import React, { useMemo } from 'react';
import { normalizeAvatar, renderAvatarSvg } from './avatarParts';

interface ProfileAvatarProps {
    profile: { avatar_url?: string | null; avatar_config?: unknown } | null | undefined;
    /** 外框大小由 className 決定（例如 w-14 h-14）；emoji 的字級另外給 */
    className?: string;
    emojiClassName?: string;
    fallback?: string;
}

/**
 * 孩子的頭像：捏過臉就畫捏的臉，還沒捏過就顯示原本的 emoji。
 * SVG 全部由 avatarParts 的常數組成，資料庫的值只拿來查表，所以可以直接插入。
 */
export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({ profile, className = '', emojiClassName = '', fallback = '👦' }) => {
    const config = normalizeAvatar(profile?.avatar_config);
    const svg = useMemo(() => (config ? renderAvatarSvg(config, { crop: 'portrait' }) : null), [config && JSON.stringify(config)]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!svg) {
        return (
            <span className={`inline-flex items-center justify-center ${className} ${emojiClassName}`} aria-hidden="true">
                {profile?.avatar_url || fallback}
            </span>
        );
    }
    return <span className={`inline-block overflow-hidden rounded-full ${className}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
};
