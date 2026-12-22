import { ReactNode } from 'react';
import { View } from 'react-native';

interface Props {
    children: ReactNode;
    background: string;
    size?: number;
}

/** A rounded square holding an icon: list rows, category tiles. */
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
