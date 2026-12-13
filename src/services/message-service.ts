export type MessageSeverity = 'success' | 'info' | 'warn' | 'error';

export interface MessageOptions {
    life?: number;
    summary?: string;
    detail: string;
    severity: MessageSeverity;
}

type MessageHandler = (message: MessageOptions) => void;

const maxPendingMessages = 10;

export default class MessageService {
    private handler?: MessageHandler;
    private pending: MessageOptions[] = [];
    private lastErrorTime: number = 0;

    /** Messages shown before a handler is registered, like the ones raised while the app starts, are delivered when it registers. */
    onNewMessage(callback: MessageHandler): void {
        this.handler = callback;
        this.pending.splice(0).forEach(callback);
    }

    show(detail: string, summary?: string, severity: MessageSeverity = 'info', life: number = 5000): void {
        if (!detail) return;

        const message = { life, summary, detail, severity };
        if (this.handler) {
            this.handler(message);
        } else if (this.pending.push(message) > maxPendingMessages) {
            this.pending.shift();
        }
    }

    success(message: string, title?: string): void {
        this.show(message, title, 'success', 4000);
    }

    info(message: string, title?: string): void {
        this.show(message, title, 'info');
    }

    warning(message: string, title?: string): void {
        this.show(message, title, 'warn');
    }

    error(message: string, title?: string, suspendable: boolean = false): void {
        const curErrTime = new Date().getTime();

        if (suspendable && this.lastErrorTime + 500 > curErrTime) {
            return;
        }

        this.lastErrorTime = curErrTime;
        this.show(message, title, 'error', 6000);
    }
}
