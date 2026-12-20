import { ReactNode } from 'react';
import { View } from 'react-native';
import T from './Text';

interface Props {
    title: string;
    children: ReactNode;
}

/** A titled block of a page. */
export default function Section({ title, children }: Props) {
    return (
        <View style={{ gap: 10, marginTop: 8 }}>
            <T variant="label">{title}</T>
            {children}
        </View>
    );
}
