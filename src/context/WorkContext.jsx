import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { StorageService } from '../utils/storage';

const WorkContext = createContext();

export const useWork = () => useContext(WorkContext);

export const WorkProvider = ({ children }) => {
    // Initialize DB
    useEffect(() => { StorageService.init(); }, []);

    const [user, setUser] = useState(JSON.parse(localStorage.getItem('v3_user')) || null);
    const [db, setDb] = useState(StorageService.getDB());
    const [settings, setSettings] = useState(StorageService.getSettings());
    const userRef = useRef(user);

    // Sync User Ref
    useEffect(() => { userRef.current = user; }, [user]);

    // Sync DB on storage event (for Admin real-time update)
    useEffect(() => {
        const handleStorage = () => {
            const newDb = StorageService.getDB();
            setDb(newDb);
            setSettings(newDb.settings);
            if (userRef.current) {
                const freshUser = newDb.users.find(u => u.id === userRef.current.id);
                if (freshUser) setUser(freshUser);
            }
        };
        window.addEventListener('storage', handleStorage);
        window.addEventListener('db_sync', handleStorage);
        return () => {
            window.removeEventListener('storage', handleStorage);
            window.removeEventListener('db_sync', handleStorage);
        };
    }, []);

    const login = (pin) => {
        const db = StorageService.getDB();
        const found = db.users.find(u => u.pin === pin);
        if (found) {
            setUser(found);
            localStorage.setItem('v3_user', JSON.stringify(found));
            return true;
        }
        return false;
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('v3_user');
    };

    const setDriverStatus = (status, extraUpdates = {}) => {
        if (!user) return;
        const updatedUser = StorageService.updateUser(user.id, { status, ...extraUpdates });
        setUser(updatedUser);
    };

    const startSession = () => {
        // "Ishni Boshlash"
        setDriverStatus('working', { current_session: { start: Date.now(), type: 'work' } });
    };

    const startLoading = () => {
        // "Yuk Ortish"
        setDriverStatus('loading', { current_session: { start: Date.now(), type: 'loading' } });
    };

    const stopLoading = () => {
        // "Yuk Ortish Tugadi"
        StorageService.incrementLoad(user.id);
        startSession();
    };

    const pauseWork = () => {
        // "Abed"
        setDriverStatus('paused', { current_session: null });
    };

    const endDay = () => {
        // "Ish kunini yakunlash"
        if (!user) return;
        const now = new Date().toLocaleTimeString();
        const freshUser = StorageService.getDB().users.find(u => u.id === user.id);
        const updatedTodayLog = { ...(freshUser?.today_log || {}), finished_at: now };

        const updatedUser = StorageService.updateUser(user.id, {
            status: 'finished',
            today_log: updatedTodayLog,
            current_session: null
        });
        setUser(updatedUser);
    };

    const resumeDay = () => {
        // "Ishni davom ettirish"
        if (!user) return;
        const freshUser = StorageService.getDB().users.find(u => u.id === user.id);
        const updatedTodayLog = { ...(freshUser?.today_log || {}), finished_at: null };

        const updatedUser = StorageService.updateUser(user.id, {
            status: 'working',
            today_log: updatedTodayLog,
            current_session: { start: Date.now(), type: 'work' }
        });
        setUser(updatedUser);
    };

    // --- MAIN SALARY ENGINE LOOP (1s Tick) ---
    useEffect(() => {
        if (!user || user.role !== 'driver' || user.status === 'finished') return;

        const interval = setInterval(() => {
            const currentUser = userRef.current;
            if (!currentUser) return;

            const { status, salary_base } = currentUser;
            const config = StorageService.getSettings();

            // 1. Calculate Earnings (DYNAMIC SCALE & CAP)
            const stats = StorageService.getMonthlyStats(currentUser.id);
            const targetTotal = (salary_base || 0) + (stats.totalAdjustments || 0);

            const alreadyEarned = stats.totalEarned || 0;
            const remainingToEarn = Math.max(0, targetTotal - alreadyEarned);

            const now = new Date();
            const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
            const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
            const remainingSeconds = remainingDays * (config.daily_hours || 8) * 3600;

            let dynamicRate = remainingSeconds > 0 ? remainingToEarn / remainingSeconds : 0;
            if (dynamicRate > 50) dynamicRate = 50;

            let shouldEarn = ['working', 'loading'].includes(status);
            let earnedThisTick = shouldEarn ? dynamicRate : 0;

            if (alreadyEarned + earnedThisTick > targetTotal) {
                earnedThisTick = Math.max(0, targetTotal - alreadyEarned);
            }

            // Only log session if actually working or loading
            if (shouldEarn) {
                StorageService.logSession(currentUser.id, status, 1, earnedThisTick);
            }

            const freshUser = StorageService.getDB().users.find(u => u.id === currentUser.id);
            setUser(freshUser);
        }, 1000);

        return () => clearInterval(interval);
    }, [user?.id, user?.role]);

    return (
        <WorkContext.Provider value={{
            user, db, settings,
            login, logout,
            startSession, startLoading, stopLoading, pauseWork, endDay, resumeDay
        }}>
            {children}
        </WorkContext.Provider>
    );
};
