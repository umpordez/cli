import { useEffect, useRef } from 'react';
import {
    Animated,
    Easing,
    StyleSheet,
    Dimensions
} from 'react-native';
import { getSkin } from '../theme/colors';

const { width, height } = Dimensions.get('window');
const { bg: BG, primary: GLOW_COLOR } = getSkin(null).dark;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SPLASH_ICON = require('../../assets/splash-icon.png');

const LOGO_Y_OFFSET = 0;

interface Props {
    onDone?: () => void;
}

export default function AnimatedSplash({ onDone }: Props) {
    const glowOpacity = useRef(new Animated.Value(0)).current;
    const glowScale = useRef(new Animated.Value(0.3)).current;
    const ringOpacity = useRef(new Animated.Value(0)).current;
    const ringScale = useRef(new Animated.Value(0.6)).current;
    const logoOpacity = useRef(new Animated.Value(0)).current;
    const logoScale = useRef(new Animated.Value(0.88)).current;
    const exitOpacity = useRef(new Animated.Value(1)).current;
    const exitScale = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        const fallback = setTimeout(() => onDone?.(), 4000);

        Animated.sequence([
            Animated.parallel([
                Animated.timing(glowOpacity, {
                    toValue: 0.22,
                    duration: 900,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(glowScale, {
                    toValue: 1,
                    duration: 900,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.sequence([
                    Animated.delay(150),
                    Animated.parallel([
                        Animated.timing(logoOpacity, {
                            toValue: 1,
                            duration: 750,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true
                        }),
                        Animated.timing(logoScale, {
                            toValue: 1,
                            duration: 850,
                            easing: Easing.out(Easing.back(1.05)),
                            useNativeDriver: true
                        })
                    ])
                ])
            ]),

            Animated.parallel([
                Animated.timing(ringOpacity, {
                    toValue: 0.18,
                    duration: 200,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(ringScale, {
                    toValue: 1.35,
                    duration: 650,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.sequence([
                    Animated.delay(150),
                    Animated.timing(ringOpacity, {
                        toValue: 0,
                        duration: 500,
                        easing: Easing.in(Easing.quad),
                        useNativeDriver: true
                    })
                ])
            ]),

            Animated.delay(420),

            Animated.parallel([
                Animated.timing(exitOpacity, {
                    toValue: 0,
                    duration: 480,
                    easing: Easing.in(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(exitScale, {
                    toValue: 1.06,
                    duration: 500,
                    easing: Easing.in(Easing.quad),
                    useNativeDriver: true
                })
            ])
        ]).start(() => {
            clearTimeout(fallback);
            onDone?.();
        });

        return () => clearTimeout(fallback);
    }, []);

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                s.root,
                { opacity: exitOpacity, transform: [{ scale: exitScale }] }
            ]}
        >
            <Animated.View
                style={[
                    s.glow,
                    {
                        opacity: glowOpacity,
                        transform: [
                            { scale: glowScale },
                            { translateY: LOGO_Y_OFFSET }
                        ]
                    }
                ]}
            />

            <Animated.View
                style={[
                    s.ring,
                    {
                        opacity: ringOpacity,
                        transform: [
                            { scale: ringScale },
                            { translateY: LOGO_Y_OFFSET }
                        ]
                    }
                ]}
            />

            <Animated.Image
                source={SPLASH_ICON}
                style={[
                    s.splash,
                    { opacity: logoOpacity, transform: [{ scale: logoScale }] }
                ]}
                resizeMode="contain"
            />
        </Animated.View>
    );
}

const GLOW_SIZE = width * 0.65;
const RING_SIZE = width * 0.58;

const s = StyleSheet.create({
    root: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: BG,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 999
    },
    glow: {
        position: 'absolute',
        width: GLOW_SIZE,
        height: GLOW_SIZE,
        borderRadius: GLOW_SIZE / 2,
        backgroundColor: GLOW_COLOR
    },
    ring: {
        position: 'absolute',
        width: RING_SIZE,
        height: RING_SIZE,
        borderRadius: RING_SIZE / 2,
        borderWidth: 1.5,
        borderColor: GLOW_COLOR,
        backgroundColor: 'transparent'
    },
    splash: {
        width: Math.min(width, height) * 0.6,
        height: Math.min(width, height) * 0.6
    }
});
