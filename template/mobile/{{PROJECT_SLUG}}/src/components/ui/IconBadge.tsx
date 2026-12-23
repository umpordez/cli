import type { ReactNode } from 'react';
import { View } from 'react-native';

interface Props {
    children: ReactNode;
    background: string;
    size?: number;
}

export default function IconBadge({
    children,
    background,
    size = 40
}: Props) {
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: size * 0.32,
                backgroundColor: background,
                alignItems: 'center',
                justifyContent: 'center'
            }}
        >
            {children}
        </View>
    );
}
