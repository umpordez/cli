import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import T from './Text';

interface Props {
    title: string;
    action?: string;
    onAction?: () => void;
    children: ReactNode;
}

/** A titled block with an optional "see all" link. */
export default function Section({
    title,
    action,
    onAction,
    children
}: Props) {
    return (
        <View style={{ gap: 10, marginTop: 8 }}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12
                }}
            >
                <T
                    variant="label"
                    numberOfLines={2}
                    style={{ flexShrink: 1 }}
                >
                    {title}
                </T>
                {!!action && (
                    <Pressable
                        onPress={onAction}
                        hitSlop={14}
                        accessibilityRole="button"
                        accessibilityLabel={action}
                    >
                        <T variant="small" tone="primary"
                            style={{ fontWeight: '700' }}>
                            {action}
                        </T>
                    </Pressable>
                )}
            </View>
            {children}
        </View>
    );
}
