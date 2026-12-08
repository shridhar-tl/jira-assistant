/** Black or white text, whichever contrasts better with the background colour. */
export function getContrastText(background: string): string {
    const hex = background.replace('#', '');
    if (hex.length !== 6) {
        return '#ffffff';
    }
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#172b4d' : '#ffffff';
}
