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
                if (freshUser) {
                    setUser(freshUser);
                    // CRITICAL: Also update localStorage to preserve session across logout/login
                    localStorage.setItem('v3_user', JSON.stringify(freshUser));
                }
            }
        };
        window.addEventListener('storage', handleStorage);
        window.addEventListener('db_sync', handleStorage);
        return () => {
            window.removeEventListener('storage', handleStorage);
            window.removeEventListener('db_sync', handleStorage);
        };
    }, []);

    // Auto day-end at 18:00
    useEffect(() => {
        if (!user || user.role !== 'driver') return;

        const checkAutoEnd = () => {
            const now = new Date();
            const hour = now.getHours();
            const minute = now.getMinutes();

            // If it's 18:00 or later and user is still working, and overtime is NOT allowed
            if (hour >= 18 && !user.overtime_allowed && ['working', 'loading', 'paused'].includes(user.status)) {
                console.log('⏰ Auto day-end at 18:00 (Overtime not allowed)');
                endDay();
            }
        };

        // Check every minute
        const interval = setInterval(checkAutoEnd, 60000);

        // Check immediately
        checkAutoEnd();

        return () => clearInterval(interval);
    }, [user]);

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
        // "Ishni Boshlash" or resume from pause/lunch
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);
        const now = Date.now();
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        if (!currentUser) return;

        // Ensure today_log exists
        if (!currentUser.today_log || currentUser.today_log.date !== todayStr) {
            let historyEntry = currentUser.work_history?.find(h => h.date === todayStr);
            currentUser.today_log = historyEntry ? {
                date: todayStr,
                total_seconds: (historyEntry.total_work_seconds || 0) + (historyEntry.total_loading_seconds || 0), // Sum work and loading for total_seconds
                total_loading_seconds: historyEntry.total_loading_seconds || 0,
                total_pause_seconds: historyEntry.total_break_seconds || 0, // Assuming break_seconds maps to pause_seconds
                total_loads: historyEntry.total_loads || 0,
                late_seconds: historyEntry.late_seconds || 0,
                late_seconds_fixed: historyEntry.late_seconds !== undefined && historyEntry.late_seconds > 0, // If late_seconds exists, it's fixed
                extra_lunch_seconds: historyEntry.extra_lunch_seconds || 0,
                is_broken: historyEntry.is_broken || false,
                total_earned: historyEntry.total_earned || 0,
                penalties: historyEntry.penalties || { late: 0, lunch: 0 }
            } : {
                date: todayStr,
                total_seconds: 0,
                total_loading_seconds: 0,
                total_pause_seconds: 0,
                total_loads: 0,
                late_seconds: 0,
                late_seconds_fixed: false,
                extra_lunch_seconds: 0,
                is_broken: false,
                total_earned: 0,
                penalties: { late: 0, lunch: 0 }
            };
        }

        // Handle pause duration if resuming
        if (currentUser.pause_start) {
            const pauseDuration = Math.floor((now - currentUser.pause_start) / 1000);
            if (currentUser.current_session?.lunch_start) {
                const extraLunchSeconds = StorageService.checkLunchOvertime(currentUser.current_session.lunch_start, now);
                if (extraLunchSeconds > 0) {
                    currentUser.today_log.extra_lunch_seconds = (currentUser.today_log.extra_lunch_seconds || 0) + extraLunchSeconds;
                    console.log(`🍽️ Lunch overtime: ${extraLunchSeconds} seconds (${Math.floor(extraLunchSeconds / 60)} minutes)`);
                }
                currentUser.current_session.lunch_start = null;
            }
            currentUser.today_log.total_pause_seconds = (currentUser.today_log.total_pause_seconds || 0) + pauseDuration;
            currentUser.pause_start = null;
        }

        // ATOMIC UPDATE DATA
        const updates = { status: 'working' };

        // 1. Arrival/Late Check (only once per day)
        if (!currentUser.today_log.late_seconds_fixed) {
            const lateSeconds = StorageService.checkLateArrival(now, currentUser.created_at || currentUser.id);
            currentUser.today_log.late_seconds = lateSeconds;
            currentUser.today_log.late_seconds_fixed = true;
            if (lateSeconds > 0) {
                console.log(`⏰ Late arrival: ${lateSeconds} seconds (${Math.floor(lateSeconds / 60)} minutes)`);
            }
        }
        updates.today_log = currentUser.today_log;

        // 2. Session Update
        const actualStart = currentUser.current_session?.actual_start || now;
        updates.current_session = {
            start: now,
            actual_start: actualStart,
            type: 'work',
            last_sync: now
        };

        const updatedUser = StorageService.updateUser(user.id, updates);
        setUser(updatedUser);
    };

    const startLoading = () => {
        // "Yuk Ortish"
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);
        const now = Date.now();

        if (currentUser) {
            // First time reporting arrival for today?
            if (!currentUser.today_log.late_seconds_fixed) {
                const lateSeconds = StorageService.checkLateArrival(now, currentUser.created_at || currentUser.id);
                currentUser.today_log.late_seconds = lateSeconds;
                currentUser.today_log.late_seconds_fixed = true;
            }

            const actualStart = currentUser.current_session?.actual_start || now;

            const updatedUser = StorageService.updateUser(user.id, {
                status: 'loading',
                today_log: currentUser.today_log, // Important to save the flag!
                current_session: {
                    start: now,
                    actual_start: actualStart,
                    type: 'loading',
                    last_sync: now
                }
            });
            setUser(updatedUser);
        }
    };

    const stopLoading = () => {
        // "Yuk Ortish Tugadi"
        StorageService.incrementLoad(user.id);
        startSession();
    };

    const pauseWork = () => {
        // "Tushlik" - store lunch start time
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);
        const now = Date.now();

        if (currentUser) {
            currentUser.pause_start = now;
            currentUser.status = 'paused';

            // Track lunch start for overtime calculation
            if (!currentUser.current_session) {
                currentUser.current_session = {};
            }
            currentUser.current_session.lunch_start = now;

            localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
            StorageService.syncUserToFirebase(user.id);
            setUser(currentUser);
        }
    };

    const endDay = () => {
        // "Ish kunini yakunlash"
        if (!user) return;

        const now = Date.now();
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        if (!currentUser) return;

        // Calculate final earnings with new salary system
        const finalEarnings = StorageService.calculateDailyEarnings(
            currentUser,
            today.getFullYear(),
            today.getMonth()
        );

        // Update today_log with final earnings
        if (currentUser.today_log) {
            currentUser.today_log.total_earned = finalEarnings;
            currentUser.today_log.finished_at = new Date().toLocaleTimeString();

            // Calculate penalties for display
            const rates = StorageService.getSecondRate(
                currentUser.monthly_salary || 0,
                today.getFullYear(),
                today.getMonth()
            );
            currentUser.today_log.penalties = {
                late: Math.floor((currentUser.today_log.late_seconds || 0) * rates.second),
                lunch: Math.floor((currentUser.today_log.extra_lunch_seconds || 0) * rates.second)
            };
        }

        // Save to work_history
        if (!currentUser.work_history) {
            currentUser.work_history = [];
        }

        const existingHistory = currentUser.work_history.find(h => h.date === todayStr);
        if (existingHistory) {
            // Update existing
            existingHistory.total_earned = finalEarnings;
            // IMPORTANT: Calculate work_seconds as TOTAL minus LOADING
            existingHistory.total_loading_seconds = currentUser.today_log?.total_loading_seconds || 0;
            existingHistory.total_work_seconds = Math.max(0, (currentUser.today_log?.total_seconds || 0) - (existingHistory.total_loading_seconds || 0));

            existingHistory.total_loads = currentUser.today_log?.total_loads || 0;
            existingHistory.late_seconds = currentUser.today_log?.late_seconds || 0;
            existingHistory.extra_lunch_seconds = currentUser.today_log?.extra_lunch_seconds || 0;
            existingHistory.is_broken = currentUser.today_log?.is_broken || false;
            existingHistory.night_work_seconds = currentUser.today_log?.night_work_seconds || 0;
            existingHistory.total_broken_seconds = currentUser.today_log?.total_broken_seconds || 0;
            existingHistory.penalties = currentUser.today_log?.penalties || { late: 0, lunch: 0 };
        } else {
            // Create new
            const loadingSecs = currentUser.today_log?.total_loading_seconds || 0;
            const totalSecs = currentUser.today_log?.total_seconds || 0;
            currentUser.work_history.push({
                date: todayStr,
                total_earned: finalEarnings,
                total_loading_seconds: loadingSecs,
                total_work_seconds: Math.max(0, totalSecs - loadingSecs),
                total_loads: currentUser.today_log?.total_loads || 0,
                late_seconds: currentUser.today_log?.late_seconds || 0,
                extra_lunch_seconds: currentUser.today_log?.extra_lunch_seconds || 0,
                is_broken: currentUser.today_log?.is_broken || false,
                night_work_seconds: currentUser.today_log?.night_work_seconds || 0,
                total_broken_seconds: currentUser.today_log?.total_broken_seconds || 0,
                penalties: currentUser.today_log?.penalties || { late: 0, lunch: 0 }
            });
        }

        // Reset for next day
        currentUser.status = 'finished';
        currentUser.current_session = null;

        localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
        StorageService.syncUserToFirebase(user.id);
        setUser(currentUser);

        console.log(`✅ Day ended. Final earnings: ${finalEarnings.toLocaleString()} UZS`);
    };

    const resumeDay = () => {
        // "Ishni davom ettirish"
        if (!user) return;
        const freshUser = StorageService.getDB().users.find(u => u.id === user.id);
        const updatedTodayLog = { ...(freshUser?.today_log || {}), finished_at: null };

        const updatedUser = StorageService.updateUser(user.id, {
            status: 'working',
            today_log: updatedTodayLog,
            current_session: { start: Date.now(), type: 'work', last_sync: Date.now() }
        });
        setUser(updatedUser);
    };

    // Report Breakdown (Mashina Buzildi)
    const reportBreakdown = () => {
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        if (currentUser && currentUser.today_log) {
            // Mark day as broken - will get only 20% of daily salary
            currentUser.today_log.is_broken = true;
            currentUser.status = 'broken';
            currentUser.current_session = null;

            localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
            StorageService.syncUserToFirebase(user.id);
            setUser(currentUser);

            console.log('🔧 Breakdown reported. Day earnings will be 20% of daily salary.');
        }
    };

    // Resolve Breakdown (Mashina Tuzatildi)
    const resolveBreakdown = () => {
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        if (currentUser) {
            currentUser.status = 'idle';
            currentUser.current_session = null;

            localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
            StorageService.syncUserToFirebase(user.id);
            setUser(currentUser);

            console.log('✅ Breakdown resolved. Status reset to idle.');
        }
    };

    // Recover offline session when app reopens
    const recoverOfflineSession = (sessionUser, elapsedSeconds) => {
        console.log(`🔄 Recovering offline session: ${elapsedSeconds} seconds`);

        const settings = StorageService.getSettings();

        // NEW SALARY SYSTEM: Daily salary based on worked days
        const now = new Date();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const monthlySalary = sessionUser.monthly_salary || sessionUser.salary_base || 5000000;
        const dailySalary = monthlySalary / daysInMonth;
        const secondRate = dailySalary / (8 * 3600);

        // Process each second separately (day/night separation)
        let totalEarnings = 0;
        let dayWorkSeconds = 0;
        let nightWorkSeconds = 0;
        let brokenSeconds = 0;

        const sessionStart = sessionUser.current_session.start;
        const todayEarnedBefore = sessionUser.today_log?.total_earned || 0;
        const isBroken = sessionUser.status === 'broken';

        for (let i = 0; i < elapsedSeconds; i++) {
            const timestamp = sessionStart + (i * 1000);
            const hour = new Date(timestamp).getHours();
            const isNight = StorageService.isNightTime(hour);

            if (isNight) {
                // Night time - no pay, just track time if needed? 
                // Currently only tracking night work specifically
                if (sessionUser.status === 'working') {
                    nightWorkSeconds++;
                }
            } else {
                // Day time
                if (isBroken) {
                    brokenSeconds++;
                    // totalEarnings += (secondRate * 0.2); // 20% rate REMOVED as per user request
                } else if (sessionUser.status === 'working' || sessionUser.status === 'loading') {
                    dayWorkSeconds++;
                    totalEarnings += secondRate;

                    // Cap at daily salary logic could apply here, but broken earnings are technically "bonus" or fallback
                    // So we might not want to cap broken earnings against the daily limit in the same way?
                    // But if we do cap, only for regular work.
                }
            }
        }

        // Log session
        if (isBroken && brokenSeconds > 0) {
            StorageService.logSession(sessionUser.id, 'broken', brokenSeconds, totalEarnings);
        } else if (dayWorkSeconds > 0) {
            StorageService.logSession(sessionUser.id, sessionUser.status, dayWorkSeconds, totalEarnings);
        }

        // Log night work separately
        if (nightWorkSeconds > 0) {
            const dbState = StorageService.getDB();
            const currentUser = dbState.users.find(u => u.id === sessionUser.id);
            if (currentUser && currentUser.today_log) {
                currentUser.today_log.night_work_seconds =
                    (currentUser.today_log.night_work_seconds || 0) + nightWorkSeconds;
                localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
                StorageService.syncUserToFirebase(sessionUser.id);
            }
        }

        // Update session start time to now
        const updatedUser = StorageService.updateUser(sessionUser.id, {
            current_session: {
                ...sessionUser.current_session,
                start: Date.now(),
                last_sync: Date.now()
            }
        });

        setUser(updatedUser);

        console.log(`✅ Offline session recovered: Type=${sessionUser.status}, Seconds=${elapsedSeconds}, Earned=${totalEarnings.toFixed(2)}`);
    };

    // --- MAIN SALARY ENGINE LOOP (1s Tick) ---
    useEffect(() => {
        if (!user || user.role !== 'driver' || user.status === 'finished') return;

        const interval = setInterval(() => {
            const currentUser = userRef.current;
            if (!currentUser) return;

            const { status, monthly_salary, salary_base } = currentUser;

            // NEW SALARY SYSTEM: Daily salary based on worked days
            const now = new Date();
            const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

            // Calculate daily salary
            const monthlySalary = monthly_salary || salary_base || 5000000;
            const dailySalary = monthlySalary / daysInMonth;
            const secondRate = dailySalary / (8 * 3600); // Per second rate for 8-hour workday

            // Check working condition
            let shouldEarn = ['working', 'loading'].includes(status);
            let isBroken = status === 'broken';

            // Check if it's night time - no payment during night work
            const currentHour = now.getHours();
            const isNight = StorageService.isNightTime(currentHour);

            let earnedThisTick = 0;

            // Earn money during day hours (8:00-18:00) OR if overtime is allowed
            if (!isNight || currentUser.overtime_allowed) {
                if (shouldEarn) {
                    earnedThisTick = secondRate;
                } else if (isBroken) {
                    // Broken: No compensation as per user request
                    earnedThisTick = 0;
                }
            }

            // Log session
            if (shouldEarn || isBroken) {
                // Track night work (before 8:00 or after 18:00)
                if (isNight && shouldEarn) {
                    // Update night work counter
                    const dbState = StorageService.getDB();
                    const userToUpdate = dbState.users.find(u => u.id === currentUser.id);
                    if (userToUpdate && userToUpdate.today_log) {
                        userToUpdate.today_log.night_work_seconds = (userToUpdate.today_log.night_work_seconds || 0) + 1;
                        localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
                        StorageService.syncUserToFirebase(currentUser.id);
                    }
                }

                // Log session (with high precision float earnings)
                StorageService.logSession(currentUser.id, status, 1, earnedThisTick);

                // Update last_sync timestamp for offline detection
                const dbState = StorageService.getDB();
                const userToUpdate = dbState.users.find(u => u.id === currentUser.id);
                if (userToUpdate && userToUpdate.current_session) {
                    userToUpdate.current_session.last_sync = Date.now();
                    localStorage.setItem('orasta_v3_db', JSON.stringify(dbState));
                    StorageService.syncUserToFirebase(currentUser.id);
                }
            }

            const freshUser = StorageService.getDB().users.find(u => u.id === currentUser.id);
            setUser(freshUser);
        }, 1000);


        return () => clearInterval(interval);
    }, [user?.id, user?.role]);

    // Check work hours and auto-end at 18:00


    // Detect and recover offline sessions when app reopens
    useEffect(() => {
        if (!user || user.role !== 'driver') return;

        // Check if there's an active session
        if (user.current_session?.start && ['working', 'loading', 'broken'].includes(user.status)) {
            const now = Date.now();
            const sessionStart = user.current_session.start;
            const lastSync = user.current_session.last_sync || sessionStart;

            // If more than 5 seconds since last sync, assume app was closed
            const elapsedSinceSync = now - lastSync;
            if (elapsedSinceSync > 5000) {
                const elapsedSeconds = Math.floor(elapsedSinceSync / 1000);
                console.log(`🔄 Offline session detected: ${elapsedSeconds} seconds`);
                recoverOfflineSession(user, elapsedSeconds);
            }
        }
    }, [user?.id]); // Only run when user changes (app reopen/login)

    // --- GEOLOCATION SERVICE (Battery Efficient) ---
    useEffect(() => {
        if (!user || user.role !== 'driver') return;

        const shouldTrack = ['working', 'loading', 'broken'].includes(user.status);
        if (!shouldTrack) return;

        console.log('📍 Starting Location Tracking...');

        let lastUpdate = 0;
        let lastLat = 0;
        let lastLng = 0;

        const success = (pos) => {
            const now = Date.now();
            const { latitude, longitude, heading, speed } = pos.coords;

            // THROTTLING LOGIC (Relaxed for smoother "Yandex-like" movement):
            // 1. Time: Update every 3 seconds (was 20s)
            // 2. Distance: Update if moved > 5 meters (was 20m)

            const timeDiff = now - lastUpdate;
            const minTime = 3000; // 3 seconds

            if (timeDiff < minTime) return;

            // Distance check (simple Euclidean approx is enough for this)
            // Distance check
            const dist = Math.sqrt(Math.pow(latitude - lastLat, 2) + Math.pow(longitude - lastLng, 2));
            // roughly 0.00005 degrees is ~5 meters
            if (dist < 0.00005 && timeDiff < 30000) return; // Still force update every 30s

            // Update State & DB
            console.log(`📍 Location Update: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);

            StorageService.updateUser(user.id, {
                location: {
                    lat: latitude,
                    lng: longitude,
                    heading: heading || 0,
                    speed: speed || 0,
                    timestamp: now
                }
            });

            lastUpdate = now;
            lastLat = latitude;
            lastLng = longitude;
        };

        const error = (err) => {
            console.warn('⚠️ Location Error:', err.message);
        };

        const id = navigator.geolocation.watchPosition(success, error, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        });

        return () => navigator.geolocation.clearWatch(id);
    }, [user?.id, user?.status]);

    return (
        <WorkContext.Provider value={{
            user, db, settings,
            login, logout,
            startSession, startLoading, stopLoading, pauseWork, endDay, resumeDay,
            reportBreakdown, resolveBreakdown
        }}>
            {children}
        </WorkContext.Provider>
    );
};
