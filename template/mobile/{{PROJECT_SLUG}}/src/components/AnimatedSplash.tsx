import { useEffect, useRef } from 'react';
import {
    Animated,
    Easing,
    StyleSheet,
    Dimensions
} from 'react-native';
import { SKINS } from '../theme/colors';

const { width, height } = Dimensions.get('window');
const BG = SKINS[0].dark.bg;
const GLOW_COLOR = SKINS[0].dark.primary;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SPLASH_ICON = require('../../assets/splash-icon.png');

const LOGO_Y_OFFSET = 0;

interface Props {
    onDone?: () => void;
}

export default function AnimatedSplash({ onDone }: Props) {
    const glowOp = useRef(new Animated.Value(0)).current;
    const glowSc = useRef(new Animated.Value(0.3)).current;
    const ringOp = useRef(new Animated.Value(0)).current;
    const ringSc = useRef(new Animated.Value(0.6)).current;
    const logoOp = useRef(new Animated.Value(0)).current;
    const logoSc = useRef(new Animated.Value(0.88)).current;
    const exitOp = useRef(new Animated.Value(1)).current;
    const exitSc = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        const fallback = setTimeout(() => {
            onDone?.();
        }, 4000);

        Animated.sequence([
            Animated.parallel([
                Animated.timing(glowOp, {
                    toValue: 0.22,
                    duration: 900,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(glowSc, {
                    toValue: 1,
                    duration: 900,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.sequence([
                    Animated.delay(150),
                    Animated.parallel([
                        Animated.timing(logoOp, {
                            toValue: 1,
                            duration: 750,
                            easing: Easing.out(Easing.quad),
                            useNativeDriver: true
                        }),
                        Animated.timing(logoSc, {
                            toValue: 1,
                            duration: 850,
                            easing: Easing.out(Easing.back(1.05)),
                            useNativeDriver: true
                        })
                    ])
                ])
            ]),

            Animated.parallel([
                Animated.timing(ringOp, {
                    toValue: 0.18,
                    duration: 200,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(ringSc, {
                    toValue: 1.35,
                    duration: 650,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.sequence([
                    Animated.delay(150),
                    Animated.timing(ringOp, {
                        toValue: 0,
                        duration: 500,
                        easing: Easing.in(Easing.quad),
                        useNativeDriver: true
                    })
                ])
            ]),

            Animated.delay(420),

            Animated.parallel([
                Animated.timing(exitOp, {
                    toValue: 0,
                    duration: 480,
                    easing: Easing.in(Easing.quad),
                    useNativeDriver: true
                }),
                Animated.timing(exitSc, {
                    toValue: 1.06,
                    duration: 500,
                    easing: Easing.in(Easing.quad),
                    useNativeDriver: true
                })
            ])
        ]).start(() => {
            clearTimeout(fallback);
            if (onDone) {
                onDone();
            }
        });

        return () => clearTimeout(fallback);
    }, []);

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                s.root,
                { opacity: exitOp, transform: [{ scale: exitSc }] }
            ]}
        >
            <Animated.View
                style={[
                    s.glow,
                    {
                        opacity: glowOp,
                        transform: [
                            { scale: glowSc },
                            { translateY: LOGO_Y_OFFSET }
                        ]
                    }
                ]}
            />

            <Animated.View
                style={[
                    s.ring,
                    {
                        opacity: ringOp,
                        transform: [
                            { scale: ringSc },
                            { translateY: LOGO_Y_OFFSET }
                        ]
                    }
                ]}
            />

            <Animated.Image
                source={SPLASH_ICON}
                style={[
                    s.splash,
                    { opacity: logoOp, transform: [{ scale: logoSc }] }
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
