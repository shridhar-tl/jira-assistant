import { createContext, useContext } from 'react';

export interface MenuItem {
    label: string;
    icon?: string;
    command?: () => void;
    disabled?: boolean;
    items?: MenuItem[];
    separator?: boolean;
}

export interface ContextMenuContextType {
    show: (event: React.MouseEvent, items: MenuItem[]) => void;
    hide: () => void;
}

export const ContextMenuContext = createContext<ContextMenuContextType | null>(null);

export function useContextMenu() {
    const context = useContext(ContextMenuContext);
    if (!context) {
        throw new Error('useContextMenu must be used within ContextMenuProvider');
    }
    return context;
}
