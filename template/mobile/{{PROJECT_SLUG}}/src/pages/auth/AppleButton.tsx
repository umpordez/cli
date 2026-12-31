import { useTranslation } from 'react-i18next';
import { Path, Svg } from 'react-native-svg';
import { useTheme } from '@/contexts/ThemeContext';
import { appleSignIn } from '@/services/sign-in/apple-sign-in';
import SocialButton from './SocialButton';
import type { SocialSignIn } from './useSocialSignIn';

const APPLE_COLORS = {
    light: { fill: '#000', ink: '#fff' },
    dark: { fill: '#fff', ink: '#000' }
};

export default function AppleButton({ running, start }: SocialSignIn) {
    const { isDark } = useTheme();
    const { t } = useTranslation();
    const { fill, ink } = isDark ? APPLE_COLORS.dark : APPLE_COLORS.light;

    return (
        <SocialButton
            icon={<AppleIcon color={ink} />}
            title={t('auth.landing.apple')}
            ink={ink}
            fill={fill}
            isRunning={running === 'apple'}
            isDisabled={!!running}
            onPress={() => {
                void start(appleSignIn);
            }}
        />
    );
}

function AppleIcon({ color }: { color: string }) {
    return (
        <Svg width={18} height={22} viewBox="0 0 814 1000">
            <Path
                d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.5-57.2-155.5-127.4C46.7 790.7 0 663 0 541.8c0-207.5 135.4-317.1 269-317.1 71 0 130.5 46.4 174.9 46.4 42.7 0 109.2-49.1 189.4-49.1 30.8 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z"
                fill={color}
            />
        </Svg>
    );
}
