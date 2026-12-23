import type { ReactNode } from 'react';
import { View } from 'react-native';
import T from './Text';

interface Props {
    icon?: ReactNode;
    title: string;
    text?: string;
    action?: ReactNode;
}

export default function EmptyState({ icon, title, text, action }: Props) {
    return (
        <View style={{ alignItems: 'center', padding: 28, gap: 8 }}>
            {icon}
            <T variant="h3" center>{title}</T>
            {!!text && <T variant="small" tone="textSec" center>{text}</T>}
            {action}
        </View>
    );
}
