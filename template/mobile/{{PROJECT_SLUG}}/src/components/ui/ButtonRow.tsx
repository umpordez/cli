import {
    Children,
    cloneElement,
    isValidElement,
    useState,
    type ReactElement,
    type ReactNode
} from 'react';
import {
    PixelRatio,
    useWindowDimensions,
    View,
    type StyleProp,
    type ViewStyle
} from 'react-native';
import { PAD_X, ROW_FONT } from './Button';

interface ButtonLike {
    title?: string;
    size?: 'sm' | 'md' | 'lg';
    icon?: ReactNode;
    variant?: string;
    style?: StyleProp<ViewStyle>;
    full?: boolean;
    oneLine?: boolean;
}

interface Props {
    children: ReactNode;
    gap?: number;
    stack?: boolean;
    style?: StyleProp<ViewStyle>;
}

const GLYPH_WIDTH = 0.6;
const ICON_WIDTH = 18 + 8;
const ICON_BUTTON_WIDTH = 48;

function isSolid(el: ReactElement<ButtonLike>): boolean {
    if (typeof el.props.title !== 'string') {
        return false;
    }
    const v = el.props.variant ?? 'primary';
    return v === 'primary' || v === 'gradient';
}

export default function ButtonRow({
    children,
    gap = 10,
    stack,
    style
}: Props) {
    const window = useWindowDimensions();
    const [width, setWidth] = useState(window.width - 40);

    const items = Children.toArray(children)
        .filter(isValidElement) as ReactElement<ButtonLike>[];
    const buttons = items.filter((el) => typeof el.props.title === 'string');
    const fixed = items.length - buttons.length;

    const scale = PixelRatio.getFontScale();
    const share = buttons.length === 0 ? 0
        : (width - gap * (items.length - 1) - fixed * ICON_BUTTON_WIDTH)
            / buttons.length;
    const fits = buttons.every((el) => {
        const size = el.props.size ?? 'md';
        const room = share - PAD_X[size] * 2 - (el.props.icon ? ICON_WIDTH : 0);
        const need = (el.props.title ?? '').length
            * ROW_FONT[size] * GLYPH_WIDTH * scale;
        return need <= room;
    });
    const column = stack || !fits;

    const ordered = column
        ? [
            ...items.filter((el) => isSolid(el)),
            ...items.filter((el) => !isSolid(el))
        ]
        : items;

    return (
        <View
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            style={[
                {
                    flexDirection: column ? 'column' : 'row',
                    alignItems: column ? 'stretch' : 'center',
                    gap
                },
                style
            ]}
        >
            {ordered.map((el) => {
                if (typeof el.props.title !== 'string') {
                    return el;
                }
                return cloneElement(el, column
                    ? { full: true }
                    : {
                        oneLine: true,
                        style: [el.props.style, { flex: 1 }]
                    });
            })}
        </View>
    );
}
