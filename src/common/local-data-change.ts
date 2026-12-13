type DataChangeListener = () => void;

const listeners = new Set<DataChangeListener>();

export function notifyLocalDataChange(): void {
    listeners.forEach((listener) => listener());
}

export function onLocalDataChange(listener: DataChangeListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
