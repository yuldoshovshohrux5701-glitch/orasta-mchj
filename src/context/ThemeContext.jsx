import { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within ThemeProvider');
    }
    return context;
};

export const ThemeProvider = ({ children }) => {
    // Mode: 'auto', 'light', 'dark'
    const [themeMode, setThemeMode] = useState(() => {
        return localStorage.getItem('theme_mode') || 'auto';
    });

    // Actual applied theme: 'light' or 'dark'
    const [currentTheme, setCurrentTheme] = useState('dark');

    // Determine theme based on time (6:00-18:00 = light, 18:00-6:00 = dark)
    const getAutoTheme = () => {
        const hour = new Date().getHours();
        return (hour >= 6 && hour < 18) ? 'light' : 'dark';
    };

    // Update current theme when mode changes
    useEffect(() => {
        let theme;

        if (themeMode === 'auto') {
            theme = getAutoTheme();

            // Check every minute if in auto mode
            const interval = setInterval(() => {
                const newTheme = getAutoTheme();
                if (newTheme !== theme) {
                    theme = newTheme;
                    setCurrentTheme(theme);
                    document.documentElement.setAttribute('data-theme', theme);
                }
            }, 60000); // Check every minute

            return () => clearInterval(interval);
        } else {
            theme = themeMode; // 'light' or 'dark'
        }

        setCurrentTheme(theme);
        document.documentElement.setAttribute('data-theme', theme);
    }, [themeMode]);

    // Save mode to localStorage
    useEffect(() => {
        localStorage.setItem('theme_mode', themeMode);
    }, [themeMode]);

    const value = {
        themeMode,
        currentTheme,
        setThemeMode,
        isLight: currentTheme === 'light',
        isDark: currentTheme === 'dark',
        isAuto: themeMode === 'auto'
    };

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
};
