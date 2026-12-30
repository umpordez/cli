import { canDraw } from './ask.js';
import { fit, hasUnicode, paint } from './style.js';

const FRAMES = hasUnicode ? '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏' : '-\\|/';

export interface Spinner {
    say(text: string): void;
    keep(line: string): void;
    stop(): void;
}

export function spin(text = ''): Spinner {
    if (!canDraw()) {
        return { say() {}, keep: line => console.log(line), stop() {} };
    }
    let frame = 0;
    let now = text;
    const clear = (): boolean => process.stdout.write('\r\x1b[2K');
    function draw(): void {
        frame = (frame + 1) % FRAMES.length;
        clear();
        process.stdout.write(
            `  ${paint('cyan', FRAMES.charAt(frame))} ${fit(now, 4)}`
        );
    }
    const timer = setInterval(draw, 80);
    draw();
    return {
        say(next) {
            now = next;
        },
        keep(line) {
            clear();
            console.log(line);
            draw();
        },
        stop() {
            clearInterval(timer);
            clear();
        }
    };
}
