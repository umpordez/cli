import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * True while the system asks for less motion (iOS "Reduce Motion",
 * Android "Remove animations"). Slides and scales become a fade, or
 * nothing; a change in the settings arrives without a restart.
 */
export function useReduceMotion(): boolean {
    const [reduce, setReduce] = useState(false);

    useEffect(() => {
        let alive = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then(value => {
                if (alive) {
                    setReduce(value);
                }
            })
            .catch(err => console.error('[motion] read failed', err));
        const sub = AccessibilityInfo.addEventListener(
            'reduceMotionChanged',
            setReduce
        );
        return () => {
            alive = false;
            sub.remove();
        };
    }, []);

    return reduce;
}
