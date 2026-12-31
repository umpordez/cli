import { canDraw } from './ask.js';
import { fit, hasUnicode, paint } from './style.js';

const FRAMES = hasUnicode ? '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏' : '-\\|/';

export interface Spinner {
    say(text: string): void;
    keep(line: string): void;
    stop(): void;
}

class LiveSpinner implements Spinner {
    private frame = 0;
    private readonly timer = setInterval(() => this.draw(), 80);

    constructor(private text: string) {
        this.draw();
    }

    private clear(): void {
        process.stdout.write('\r\x1b[2K');
    }

    private draw(): void {
        this.frame = (this.frame + 1) % FRAMES.length;
        this.clear();
        process.stdout.write(`  ${paint('cyan', FRAMES.charAt(this.frame))} `
            + fit(this.text, 4));
    }

    say(text: string): void {
        this.text = text;
    }

    keep(line: string): void {
        this.clear();
        console.log(line);
        this.draw();
    }

    stop(): void {
        clearInterval(this.timer);
        this.clear();
    }
}

class QuietSpinner implements Spinner {
    say(): void {}

    keep(line: string): void {
        console.log(line);
    }

    stop(): void {}
}

export function spin(text = ''): Spinner {
    return canDraw() ? new LiveSpinner(text) : new QuietSpinner();
}
