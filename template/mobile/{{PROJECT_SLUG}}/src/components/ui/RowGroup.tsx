import { Children, Fragment, ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import Card from './Card';

interface Props {
    children: ReactNode;
    // Where the hairline starts: 52 lines it up with the titles of
    // rows that have an IconBadge on the left.
    inset?: number;
}

/** Rows in one card, with hairlines between them. */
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
