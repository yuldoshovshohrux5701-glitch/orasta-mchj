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
        // "Ishni Boshlash" or resume from pause
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        // If resuming from pause, calculate pause duration
        if (currentUser && currentUser.pause_start) {
            const pauseDuration = Math.floor((Date.now() - currentUser.pause_start) / 1000);

            // Update today_log with pause time
            if (currentUser.today_log) {
                currentUser.today_log.total_pause_seconds = (currentUser.today_log.total_pause_seconds || 0) + pauseDuration;
            }

            currentUser.pause_start = null;
            StorageService.saveDB(dbState);
        }

        setDriverStatus('working', { current_session: { start: Date.now(), type: 'work', last_sync: Date.now() } });
    };

    const startLoading = () => {
        // "Yuk Ortish"
        setDriverStatus('loading', { current_session: { start: Date.now(), type: 'loading', last_sync: Date.now() } });
    };

    const stopLoading = () => {
        // "Yuk Ortish Tugadi"
        StorageService.incrementLoad(user.id);
        startSession();
    };

    const pauseWork = () => {
        // "Abet" - store pause start time
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        if (currentUser) {
            currentUser.pause_start = Date.now();
            currentUser.status = 'paused';
            currentUser.current_session = null;
            StorageService.saveDB(dbState);
            setUser(currentUser);
        }
    };

    const endDay = () => {
        // "Ish kunini yakunlash"
        if (!user) return;
        const now = new Date().toLocaleTimeString();
        const freshUser = StorageService.getDB().users.find(u => u.id === user.id);
        const updatedTodayLog = { ...(freshUser?.today_log || {}), finished_at: now };

        // Save night work, pause, and breakdown data to work_history
        const today = new Date().toISOString().split('T')[0];
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        if (currentUser && currentUser.work_history) {
            const todayHistory = currentUser.work_history.find(h => h.date === today);
            if (todayHistory && currentUser.today_log) {
                todayHistory.night_work_seconds = currentUser.today_log.night_work_seconds || 0;
                todayHistory.total_pause_seconds = currentUser.today_log.total_pause_seconds || 0;
                todayHistory.total_broken_seconds = currentUser.today_log.total_broken_seconds || 0;
                todayHistory.total_broken_earnings = currentUser.today_log.total_broken_earnings || 0;
                todayHistory.breakdown_events = currentUser.today_log.breakdown_events || [];
            }
            StorageService.saveDB(dbState);
        }

        // APPLY PENALTIES: Calculate actual daily earnings with penalties
        const penaltyResult = StorageService.calculateDailyEarnings(currentUser, today);

        // Adjust today's earnings based on penalties
        if (penaltyResult && currentUser) {
            const dbState2 = StorageService.getDB();
            const userToUpdate = dbState2.users.find(u => u.id === user.id);

            if (userToUpdate && userToUpdate.today_log) {
                // Store penalty information
                userToUpdate.today_log.daily_salary = penaltyResult.dailySalary;
                userToUpdate.today_log.work_penalty = penaltyResult.workPenalty;
                userToUpdate.today_log.break_penalty = penaltyResult.breakPenalty;
                userToUpdate.today_log.actual_earned = penaltyResult.actualDailySalary;

                // Apply penalty by adjusting earned amount
                const todayHistory2 = userToUpdate.work_history?.find(h => h.date === today);
                if (todayHistory2) {
                    todayHistory2.total_earned = penaltyResult.actualDailySalary;
                }

                StorageService.saveDB(dbState2);

                console.log(`📊 Day ended with penalties & breakdown:
                    Daily Salary: ${penaltyResult.dailySalary.toFixed(2)}
                    Work Penalty: -${penaltyResult.workPenalty.toFixed(2)}
                    Break Penalty: -${penaltyResult.breakPenalty.toFixed(2)}
                    Broken Earned (+): ${(userToUpdate.today_log.total_broken_earnings || 0).toFixed(2)}
                    Actual Earned: ${penaltyResult.actualDailySalary.toFixed(2)}`);
            }
        }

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
            current_session: { start: Date.now(), type: 'work', last_sync: Date.now() }
        });
        setUser(updatedUser);
    };

    // Report Breakdown (Mashina Buzildi)
    const reportBreakdown = () => {
        setDriverStatus('broken', {
            current_session: { start: Date.now(), type: 'broken', last_sync: Date.now() },
            current_breakdown_start: Date.now()
        });
    };

    // Resolve Breakdown (Mashina Tuzatildi)
    const resolveBreakdown = () => {
        // Log the event for detailed history
        const dbState = StorageService.getDB();
        const currentUser = dbState.users.find(u => u.id === user.id);

        if (currentUser && currentUser.current_breakdown_start) {
            const start = currentUser.current_breakdown_start;
            const end = Date.now();
            const duration = Math.floor((end - start) / 1000);

            // Calculate what was earned during this breakdown
            const now = new Date();
            const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
            const dailySalary = currentUser.salary_base / daysInMonth;
            const secondRate = dailySalary / (8 * 3600);
            const breakdownEarnings = duration * (secondRate * 0.2);

            const event = {
                start, end, duration,
                earned: breakdownEarnings
            };

            if (!currentUser.today_log) currentUser.today_log = {};
            if (!currentUser.today_log.breakdown_events) currentUser.today_log.breakdown_events = [];

            currentUser.today_log.breakdown_events.push(event);
            currentUser.current_breakdown_start = null;

            // Sync to work_history immediately
            const today = new Date().toISOString().split('T')[0];
            if (!currentUser.work_history) currentUser.work_history = [];
            let todayHistory = currentUser.work_history.find(h => h.date === today);
            if (todayHistory) {
                if (!todayHistory.breakdown_events) todayHistory.breakdown_events = [];
                todayHistory.breakdown_events.push(event);
            }

            StorageService.saveDB(dbState);
        }

        // Return to working status
        setDriverStatus('working', {
            current_session: { start: Date.now(), type: 'work', last_sync: Date.now() }
        });
    };

    // Recover offline session when app reopens
    const recoverOfflineSession = (sessionUser, elapsedSeconds) => {
        console.log(`🔄 Recovering offline session: ${elapsedSeconds} seconds`);

        const settings = StorageService.getSettings();

        // NEW SALARY SYSTEM: Daily salary based on worked days
        const now = new Date();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const dailySalary = sessionUser.salary_base / daysInMonth;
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
                    totalEarnings += (secondRate * 0.2); // 20% rate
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
                StorageService.saveDB(dbState);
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

            const { status, salary_base } = currentUser;

            // NEW SALARY SYSTEM: Daily salary based on worked days
            const now = new Date();
            const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

            // Calculate daily salary
            const dailySalary = salary_base / daysInMonth;
            const secondRate = dailySalary / (8 * 3600); // Per second rate for 8-hour workday

            // Check working condition
            let shouldEarn = ['working', 'loading'].includes(status);
            let isBroken = status === 'broken';

            // Check if it's night time - no payment during night work
            const currentHour = now.getHours();
            const isNight = StorageService.isNightTime(currentHour);

            let earnedThisTick = 0;

            // Only earn money during day hours (8:00-18:00)
            if (!isNight) {
                if (shouldEarn) {
                    earnedThisTick = secondRate;
                    // Cap at daily salary logic... (omitted for brevity, handled by endDay mostly)
                } else if (isBroken) {
                    // Broken: 20% of rate
                    earnedThisTick = secondRate * 0.2;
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
                        StorageService.saveDB(dbState);
                    }
                }

                // Log session (with calculated earnings)
                StorageService.logSession(currentUser.id, status, 1, earnedThisTick);

                // Update last_sync timestamp for offline detection
                const dbState = StorageService.getDB();
                const userToUpdate = dbState.users.find(u => u.id === currentUser.id);
                if (userToUpdate && userToUpdate.current_session) {
                    userToUpdate.current_session.last_sync = Date.now();
                    StorageService.saveDB(dbState);
                }
            }

            const freshUser = StorageService.getDB().users.find(u => u.id === currentUser.id);
            setUser(freshUser);
        }, 1000);


        return () => clearInterval(interval);
    }, [user?.id, user?.role]);

    // Check work hours and auto-end at 18:00
    useEffect(() => {
        if (!user || user.role !== 'driver') return;

        const checkWorkHours = () => {
            const now = new Date();
            const currentHour = now.getHours();

            // Auto-end at 18:00 if overtime not allowed AND NOT BROKEN? 
            // If broken, maybe we shouldn't auto-end? 
            // Assumption: Rules are same, so it ends at 18:00 regardless.
            if (currentHour >= 18 && !user.overtime_allowed && user.status !== 'finished' && user.status !== 'idle') {
                console.log('⏰ Auto-ending work at 18:00');
                endDay();
                alert('⏰ Ish vaqti tugadi! Ish avtomatik yakunlandi.');
            }
        };

        const interval = setInterval(checkWorkHours, 60000);
        checkWorkHours();

        return () => clearInterval(interval);
    }, [user?.id, user?.overtime_allowed, user?.status]);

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

            // THROTTLING LOGIC:
            // 1. Time: At least 20 seconds between updates
            // 2. Distance: At least 20 meters difference (approx)
            // Exception: If speed is high (> 30km/h), update more frequently (every 10s)

            const timeDiff = now - lastUpdate;
            const isHighSpeed = (speed || 0) > 8.3; // > 30 km/h
            const minTime = isHighSpeed ? 10000 : 20000;

            if (timeDiff < minTime) return;

            // Distance check (simple Euclidean approx is enough for this)
            const dist = Math.sqrt(Math.pow(latitude - lastLat, 2) + Math.pow(longitude - lastLng, 2));
            // roughly 0.0002 degrees is ~20 meters
            if (dist < 0.0002 && timeDiff < 60000) return; // Force update every 1 min even if still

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
