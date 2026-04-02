export function getThemeColors(lightMode: boolean) {
    return {
        background: lightMode ? 0xF8FAFC : 0x0F1117,
        axis: lightMode ? 0xCBD5E1 : 0x1E2A38,
        tickLabel: lightMode ? 0x475569 : 0xCBD5E1,
        title: lightMode ? 0x1E293B : 0xE2E8F0,
    };
}
