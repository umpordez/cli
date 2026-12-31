import type { ReactNode } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity
} from 'react-native';

interface Props {
    icon: ReactNode;
    title: string;
    ink: string;
    fill: string;
    border?: string;
    isRunning: boolean;
    isDisabled: boolean;
    onPress: () => void;
}

export default function SocialButton({
    icon, title, ink, fill, border = fill, isRunning, isDisabled, onPress
}: Props) {
    return (
        <TouchableOpacity
            style={[
                s.button,
                { backgroundColor: fill, borderColor: border },
                isDisabled && s.disabled
            ]}
            onPress={onPress}
            activeOpacity={0.88}
            disabled={isDisabled}
        >
            {isRunning ? <ActivityIndicator color={ink} /> : (
                <>
                    {icon}
                    <Text style={[s.title, { color: ink }]}>{title}</Text>
                </>
            )}
        </TouchableOpacity>
    );
}

const s = StyleSheet.create({
    button: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        borderRadius: 16,
        borderWidth: 1,
        height: 56
    },
    disabled: { opacity: 0.5 },
    title: {
        fontSize: 16,
        fontWeight: '500'
    }
});
