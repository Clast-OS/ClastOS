/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    content: [
        './src/renderer/**/*.{ts,tsx,html}',
        './src/renderer/index.html',
    ],
    theme: {
        extend: {
            colors: {
                border: "hsl(var(--border))",
                input: "hsl(var(--input))",
                ring: "hsl(var(--ring))",
                background: "hsl(var(--background))",
                foreground: "hsl(var(--foreground))",
                primary: {
                    DEFAULT: "hsl(var(--primary))",
                    foreground: "hsl(var(--primary-foreground))",
                },
                secondary: {
                    DEFAULT: "hsl(var(--secondary))",
                    foreground: "hsl(var(--secondary-foreground))",
                },
                destructive: {
                    DEFAULT: "hsl(var(--destructive))",
                    foreground: "hsl(var(--destructive-foreground))",
                },
                muted: {
                    DEFAULT: "hsl(var(--muted))",
                    foreground: "hsl(var(--muted-foreground))",
                },
                accent: {
                    DEFAULT: "hsl(var(--accent))",
                    foreground: "hsl(var(--accent-foreground))",
                },
                popover: {
                    DEFAULT: "hsl(var(--popover))",
                    foreground: "hsl(var(--popover-foreground))",
                },
                card: {
                    DEFAULT: "hsl(var(--card))",
                    foreground: "hsl(var(--card-foreground))",
                },
                base: "var(--color-base)",
                surface: "var(--color-surface)",
                elevated: "var(--color-elevated)",
                hover: "var(--color-hover)",
                borderColor: "var(--color-border)",
                "border-light": "var(--color-border-light)",
                "text-primary": "var(--color-text-primary)",
                "text-secondary": "var(--color-text-secondary)",
                "text-muted": "var(--color-text-muted)",
                "text-disabled": "var(--color-text-disabled)",
                accentColor: "var(--color-accent)",
                "accent-hover": "var(--color-accent-hover)",
                "accent-muted": "var(--color-accent-muted)",
                success: "var(--color-success)",
                warning: "var(--color-warning)",
                error: "var(--color-error)",
                info: "var(--color-info)",
                agent: "var(--color-agent)",
                "scrollbar-track": "var(--color-scrollbar-track)",
                "scrollbar-thumb": "var(--color-scrollbar-thumb)",
                "scrollbar-thumb-hover": "var(--color-scrollbar-thumb-hover)",
            },
            borderRadius: {
                lg: "6px",
                md: "calc(6px - 2px)",
                sm: "calc(6px - 4px)",
            },
        },
    },
    plugins: [],
}
