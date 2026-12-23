import type { ReactNode } from 'react';
import { Children, Fragment } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import Card from './Card';

interface Props {
    children: ReactNode;
    inset?: number;
}

export default function RowGroup({ children, inset = 0 }: Props) {
    const { colors } = useTheme();
    return (
        <Card padded={false} style={{ paddingHorizontal: 16 }}>
            {Children.toArray(children).map((row, i) => (
                <Fragment key={i}>
                    {i > 0 && (
                        <View
                            style={{
                                height: 1,
                                marginLeft: inset,
                                backgroundColor: colors.border
                            }}
                        />
                    )}
                    {row}
                </Fragment>
            ))}
        </Card>
    );
}
