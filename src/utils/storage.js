import { db } from '../firebase';
import { ref, onValue, set, update, get } from 'firebase/database';

// Initial Mock Data with V3 Schema
const DEFAULT_SETTINGS = {
    work_days_per_month: 26,
    daily_hours: 8,
    loading_max_minutes: 120, // 2 hours
    auto_pause_minutes: 10,
    min_salary_base: 1000000,
    max_salary_base: 50000000,
    fuel_price_per_liter: 12000, // UZS per liter
    public_contract: "1. ORASTA AVTO MCHJ va Haydovchi o'rtasidagi Shartnoma.\n2. Har bir ish kuni 8 soat deb hisoblanadi.\n3. Yo'l harakati qoidalariga rioya qilish shart.",
    sms_email: 'yuldoshovshohrux390@gmail.com', // Eskiz.uz email
    sms_password: 'Shohrux5701', // Eskiz.uz password
    default_work_start: '08:00',
    default_work_end: '18:00',
    auto_end_enabled: true
};

const DEFAULT_USERS = [
    { id: 99, name: 'Admin', role: 'admin', pin: '9091' }
];

const DB_KEY = 'orasta_v3_db';
let isInitializedFromFirebase = false;
let isInitStarted = false;
let isCloudConnected = false;
let onReadyListeners = [];

const triggerReady = () => {
    isInitializedFromFirebase = true;
    onReadyListeners.forEach(cb => cb());
    onReadyListeners = [];
    // Mobile browsers handle custom events better than standard 'storage' for same-page updates
    window.dispatchEvent(new Event('db_sync'));
};

// Helper for consistent Date format (Fixed YYYY-MM-DD for storage keys)
const getTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ============================================
// SALARY CALCULATION HELPERS (Per-Second Precision)
// ============================================

/**
 * Calculate per-second salary rate based on monthly salary and actual month days
 * @param {number} monthly_salary - Monthly salary in UZS
 * @param {number} year - Year
 * @param {number} month - Month (0-11)
 * @returns {object} - {daily, hourly, minute, second} rates
 */
const getSecondRate = (monthly_salary, year, month) => {
    const daysInMonth = new Date(year, month + 1, 0).getDate(); // 28-31
    const dailySalary = monthly_salary / daysInMonth;
    const hourlySalary = dailySalary / 7; // 7 hours work (excluding 1h lunch)
    const minuteSalary = hourlySalary / 60;
    const secondSalary = minuteSalary / 60;

    return {
        daily: dailySalary,
        hourly: hourlySalary,
        minute: minuteSalary,
        second: secondSalary
    };
};

/**
 * Check if driver arrived late (after 08:00)
 * @param {Date|number} actual_start - Actual arrival timestamp
 * @returns {number} - Late seconds (0 if on time)
 */
const checkLateArrival = (actual_start) => {
    const arrival = new Date(actual_start);
    const expected = new Date(arrival);
    expected.setHours(8, 0, 0, 0); // 08:00:00

    if (arrival > expected) {
        return Math.floor((arrival - expected) / 1000); // seconds
    }
    return 0;
};

/**
 * Check lunch overtime (allowed: 60 minutes)
 * @param {Date|number} lunch_start - Lunch start timestamp
 * @param {Date|number} lunch_end - Lunch end timestamp
 * @returns {number} - Extra lunch seconds (0 if within limit)
 */
const checkLunchOvertime = (lunch_start, lunch_end) => {
    const allowed = 60 * 60; // 60 minutes = 3600 seconds
    const actual = Math.floor((lunch_end - lunch_start) / 1000);
    return Math.max(0, actual - allowed);
};

/**
 * Calculate daily earnings with penalties and breakdown logic
 * @param {object} driver - Driver object with today_log and monthly_salary
 * @param {number} year - Year
 * @param {number} month - Month (0-11)
 * @returns {number} - Final earnings in UZS
 */
const calculateDailyEarnings = (driver, year, month) => {
    const rates = getSecondRate(driver.monthly_salary || 0, year, month);

    // CRITICAL: If machine is broken, only 20% of daily salary
    if (driver.today_log?.is_broken) {
        return Math.floor(rates.daily * 0.2);
    }

    // Normal calculation
    const workSeconds = driver.today_log?.work_seconds || 0;
    const lateSeconds = driver.today_log?.late_seconds || 0;
    const extraLunchSeconds = driver.today_log?.extra_lunch_seconds || 0;

    // Base earnings
    let earnings = workSeconds * rates.second;

    // Penalties
    const latePenalty = lateSeconds * rates.second;
    const lunchPenalty = extraLunchSeconds * rates.second;

    // Final calculation
    earnings = earnings - latePenalty - lunchPenalty;

    return Math.max(0, Math.floor(earnings)); // Round down to whole UZS
};
export const StorageService = {
    // Initialize DB and Firebase Sync
    init: () => {
        if (isInitStarted) return;
        isInitStarted = true;

        console.log('👷 Init Storage Service...');

        // 1. Initial Local Setup (if first time ever on any device)
        if (!localStorage.getItem(DB_KEY)) {
            const initialDb = { settings: DEFAULT_SETTINGS, users: DEFAULT_USERS, logs: [] };
            localStorage.setItem(DB_KEY, JSON.stringify(initialDb));
        }

        // 2. Start Firebase Realtime Listener
        console.log('📡 Starting Firebase Sync...');
        const dbRef = ref(db, 'app_data');
        onValue(dbRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                console.log('🔄 Syncing from Firebase...');

                // FORCE UPDATE: Ensure admin PIN is always 9091
                if (data.users && data.users.length > 0) {
                    let needsUpdate = false;

                    const adminUser = data.users.find(u => u.id === 99);
                    if (adminUser && adminUser.pin !== '9091') {
                        console.log('🔧 Updating admin PIN to 9091...');
                        adminUser.pin = '9091';
                        needsUpdate = true;
                    }

                    // MIGRATION: Ensure all drivers have monthly_salary
                    data.users.forEach(u => {
                        if (u.role === 'driver' && !u.monthly_salary) {
                            console.log(`💰 Adding default monthly_salary for ${u.name}`);
                            u.monthly_salary = 5000000; // Default 5M UZS
                            needsUpdate = true;
                        }
                    });

                    localStorage.setItem(DB_KEY, JSON.stringify(data));

                    if (needsUpdate) {
                        set(ref(db, 'app_data'), data);
                    }
                } else {
                    localStorage.setItem(DB_KEY, JSON.stringify(data));
                }

                triggerReady();
                window.dispatchEvent(new Event('storage'));
                window.dispatchEvent(new Event('db_sync'));
            } else {
                // If Firebase is empty, initialize it with local data
                console.log('📤 Initializing Firebase with local data...');
                const localDb = StorageService.getDB();
                set(ref(db, 'app_data'), localDb).then(() => {
                    triggerReady();
                });
            }
        }, (error) => {
            console.error('❌ Firebase Sync Error:', error);
            // Fallback: If Firebase fails, allow the app to work with local data
            // so the user isn't stuck forever. 
            triggerReady();
        });

        // 3. EMERGENCY TIMEOUT (Strong Action)
        // If after 5s we are still "Connecting", force start with local data
        setTimeout(() => {
            if (!isInitializedFromFirebase) {
                console.warn('⚠️ Sync Timeout (5s) - Moving to Local Mode');
                triggerReady();
            }
        }, 5000);

        // 4. Track Connection State
        const connectedRef = ref(db, ".info/connected");
        onValue(connectedRef, (snap) => {
            isCloudConnected = snap.val() === true;
            if (isCloudConnected) {
                console.log('✅ Firebase: Connected to Cloud');
            } else {
                console.warn('⚠️ Firebase: Disconnected / Offline Mode');
            }
            window.dispatchEvent(new Event('db_sync'));
        });
    },

    isCloudConnected: () => isCloudConnected,

    getSyncStatus: () => {
        if (!isInitStarted) return 'Initializing...';
        if (isCloudConnected && isInitializedFromFirebase) return 'Online (Cloud)';
        if (!isCloudConnected && isInitializedFromFirebase) return 'Offline (Local)';
        return 'Connecting...';
    },

    onReady: (callback) => {
        if (isInitializedFromFirebase) callback();
        else onReadyListeners.push(callback);
    },

    isReady: () => isInitializedFromFirebase,

    getDB: () => {
        try {
            return JSON.parse(localStorage.getItem(DB_KEY) || '{"settings":{}, "users":[], "logs":[]}');
        } catch (e) {
            return { settings: DEFAULT_SETTINGS, users: DEFAULT_USERS, logs: [] };
        }
    },

    saveDB: (dbData) => {
        // Validation: Never save empty SMS credentials
        if (dbData.settings) {
            if (!dbData.settings.sms_email && DEFAULT_SETTINGS.sms_email) dbData.settings.sms_email = DEFAULT_SETTINGS.sms_email;
            if (!dbData.settings.sms_password && DEFAULT_SETTINGS.sms_password) dbData.settings.sms_password = DEFAULT_SETTINGS.sms_password;
        }

        localStorage.setItem(DB_KEY, JSON.stringify(dbData));

        // Push to Firebase ONLY if we've already synced at least once
        // This prevents overwriting the remote DB with local defaults on first mount
        if (isInitializedFromFirebase) {
            set(ref(db, 'app_data'), dbData).catch(e => console.error('🔴 DB Save Error:', e));
        }

        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new Event('db_sync'));
    },

    updateUser: (userId, updates) => {
        const dbState = StorageService.getDB();
        const userIndex = dbState.users.findIndex(u => u.id === userId);
        if (userIndex === -1) return null;

        const updatedUser = { ...dbState.users[userIndex], ...updates };
        dbState.users[userIndex] = updatedUser;

        // Standard local save
        localStorage.setItem(DB_KEY, JSON.stringify(dbState));

        // Granular Firebase Push (BETTER FOR PERFORMANCE & SYNC)
        if (isInitializedFromFirebase) {
            update(ref(db, `app_data/users/${userIndex}`), updates).catch(e => console.error('🔴 User Update Error:', e));
        }

        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new Event('db_sync'));
        return updatedUser;
    },

    getSettings: () => {
        const dbState = StorageService.getDB();
        const storedSettings = dbState.settings || {};
        return { ...DEFAULT_SETTINGS, ...storedSettings };
    },

    registerUser: ({ name, phone, pin }) => {
        const dbState = StorageService.getDB();
        const newId = Date.now();
        const newUser = {
            id: newId,
            name: name,
            role: 'driver',
            pin: pin || phone.slice(-4),
            phone: phone,
            salary_base: 3000000,
            status: 'idle',
            today_log: { date: getTodayStr(), total_earned: 0, total_seconds: 0, total_loads: 0 }
        };

        dbState.users.push(newUser);
        StorageService.saveDB(dbState);
        return newUser;
    },

    deleteUser: (userId) => {
        const dbState = StorageService.getDB();
        dbState.users = dbState.users.filter(u => u.id !== userId);
        StorageService.saveDB(dbState);
    },

    updateSettings: (newSettings) => {
        const dbState = StorageService.getDB();
        dbState.settings = { ...dbState.settings, ...newSettings };
        StorageService.saveDB(dbState);
        return dbState.settings;
    },

    // Log a completed session segment
    logSession: (userId, type, seconds, earned) => {
        const dbState = StorageService.getDB();
        const userIndex = dbState.users.findIndex(u => u.id === userId);
        if (userIndex === -1) return;

        const user = dbState.users[userIndex];
        const today = getTodayStr();

        if (user.today_log?.date !== today) {
            user.today_log = {
                date: today,
                arrived_at: null,
                finished_at: null,
                total_earned: 0,
                total_seconds: 0,
                total_loads: 0,
                total_pause_seconds: 0,
                night_work_seconds: 0,
                total_broken_seconds: 0,
                total_broken_earnings: 0,
                breakdown_events: []
            };
        }

        user.today_log.total_earned += earned;

        // Only count seconds for day work (when earning money)
        if (type === 'working' && earned > 0) {
            user.today_log.total_seconds += seconds;
        } else if (type === 'broken') {
            user.today_log.total_broken_seconds = (user.today_log.total_broken_seconds || 0) + seconds;
            user.today_log.total_broken_earnings = (user.today_log.total_broken_earnings || 0) + earned;
        }

        if (!user.work_history) user.work_history = [];
        let dayHistory = user.work_history.find(h => h.date === today);
        if (!dayHistory) {
            dayHistory = {
                date: today,
                total_work_seconds: 0,
                total_break_seconds: 0,
                total_loading_seconds: 0,
                total_broken_seconds: 0,
                total_broken_earnings: 0,
                total_earned: 0,
                total_loads: 0,
                total_pause_seconds: 0,
                night_work_seconds: 0,
                breakdown_events: []
            };
            user.work_history.push(dayHistory);
        }

        if (type === 'working') {
            if (earned > 0) {
                dayHistory.total_work_seconds += seconds;
                dayHistory.total_earned += earned;
            } else {
                dayHistory.total_break_seconds += seconds;
            }
        } else if (type === 'loading') {
            if (earned > 0) {
                dayHistory.total_loading_seconds += seconds;
                dayHistory.total_earned += earned;
            }
        } else if (type === 'broken') {
            dayHistory.total_broken_seconds = (dayHistory.total_broken_seconds || 0) + seconds;
            dayHistory.total_broken_earnings = (dayHistory.total_broken_earnings || 0) + earned;
            dayHistory.total_earned += earned;
        } else if (['paused', 'paused_idle', 'arrived'].includes(type)) {
            dayHistory.total_break_seconds += seconds;
        }

        StorageService.saveDB(dbState);
    },

    incrementLoad: (userId) => {
        const dbState = StorageService.getDB();
        const userIndex = dbState.users.findIndex(u => u.id === userId);
        if (userIndex === -1) return;

        const user = dbState.users[userIndex];
        const today = getTodayStr();

        if (user.today_log?.date !== today) {
            user.today_log = { date: today, arrived_at: null, finished_at: null, total_earned: 0, total_seconds: 0, total_loads: 0 };
        }

        user.today_log.total_loads++;

        if (!user.work_history) user.work_history = [];
        let dayHistory = user.work_history.find(h => h.date === today);
        if (!dayHistory) {
            dayHistory = { date: today, total_work_seconds: 0, total_break_seconds: 0, total_loading_seconds: 0, total_earned: 0, total_loads: 0 };
            user.work_history.push(dayHistory);
        }
        dayHistory.total_loads++;

        StorageService.saveDB(dbState);
    },

    addSalaryAdjustment: (userId, type, amount, reason) => {
        const dbState = StorageService.getDB();
        const userIndex = dbState.users.findIndex(u => u.id === userId);
        if (userIndex < 0) return false;

        const adjustment = {
            id: Date.now(),
            type,
            amount: Number(amount),
            reason: reason || (type === 'add' ? 'Bonus' : 'Chegirma'),
            date: Date.now(),
            admin_id: JSON.parse(localStorage.getItem('v3_user'))?.id || 99
        };

        const user = dbState.users[userIndex];
        if (!user.salary_adjustments) user.salary_adjustments = [];
        user.salary_adjustments.push(adjustment);

        localStorage.setItem(DB_KEY, JSON.stringify(dbState));

        if (isInitializedFromFirebase) {
            update(ref(db, `app_data/users/${userIndex}`), {
                salary_adjustments: user.salary_adjustments
            }).catch(e => console.error('🔴 Salary Adj Error:', e));
        }

        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new Event('db_sync'));
        return adjustment;
    },

    getSalaryAdjustments: (userId) => {
        const dbState = StorageService.getDB();
        const user = dbState.users.find(u => u.id === userId);
        return user?.salary_adjustments || [];
    },

    getTotalAdjustments: (userId) => {
        const adjustments = StorageService.getSalaryAdjustments(userId);
        return adjustments.reduce((sum, a) => a.type === 'add' ? sum + a.amount : sum - a.amount, 0);
    },

    saveWorkSession: (userId, sessionType, startTime, endTime) => {
        const dbState = StorageService.getDB();
        const userIndex = dbState.users.findIndex(u => u.id === userId);
        if (userIndex < 0) return;

        const today = getTodayStr();
        if (!dbState.users[userIndex].work_history) dbState.users[userIndex].work_history = [];

        let todayHistory = dbState.users[userIndex].work_history.find(h => h.date === today);
        if (!todayHistory) {
            todayHistory = { date: today, sessions: [], total_work_seconds: 0, total_break_seconds: 0, total_loading_seconds: 0 };
            dbState.users[userIndex].work_history.push(todayHistory);
        }

        const duration = Math.floor((endTime - startTime) / 1000);
        if (sessionType === 'work') todayHistory.total_work_seconds += duration;
        else if (sessionType === 'break') todayHistory.total_break_seconds += duration;
        else if (sessionType === 'loading') todayHistory.total_loading_seconds += duration;
        else if (sessionType === 'broken') todayHistory.total_broken_seconds = (todayHistory.total_broken_seconds || 0) + duration;

        StorageService.saveDB(dbState);
    },

    getWorkHistory: (userId, days = 7) => {
        const dbState = StorageService.getDB();
        const user = dbState.users.find(u => u.id === userId);
        if (!user?.work_history) return [];
        return user.work_history.slice(-days).reverse();
    },

    getMonthlyStats: (userId) => {
        const dbState = StorageService.getDB();
        const user = dbState.users.find(u => u.id === userId);
        if (!user) return { totalEarned: 0, totalAdjustments: 0 };

        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        const totalEarned = (user.work_history || []).reduce((sum, h) => {
            const hDate = new Date(h.date.replace(/-/g, '/')); // Robust parsing for YYYY-MM-DD
            return (hDate.getMonth() === currentMonth && hDate.getFullYear() === currentYear) ? sum + (h.total_earned || 0) : sum;
        }, 0);

        const totalAdjustments = (user.salary_adjustments || []).reduce((sum, a) => {
            const aDate = new Date(a.date);
            return (aDate.getMonth() === currentMonth && aDate.getFullYear() === currentYear) ? sum + (a.type === 'add' ? a.amount : -a.amount) : sum;
        }, 0);

        return { totalEarned, totalAdjustments };
    },

    clearDB: () => {
        if (confirm('Barcha ma\'lumotlar (Firebase-dagi ham) o\'chib ketadi. Rozimisiz?')) {
            set(ref(db, 'app_data'), null).then(() => {
                localStorage.removeItem(DB_KEY);
                localStorage.removeItem('v3_user');
                window.location.reload();
            });
        }
    },

    forceSyncToCloud: () => {
        const localDb = StorageService.getDB();
        console.log('🚀 Manually forcing Local -> Cloud sync...');
        return set(ref(db, 'app_data'), localDb)
            .then(() => {
                alert('Muvaffaqiyatli bulutga yuklandi!');
                return true;
            })
            .catch(e => {
                console.error('🔴 Force sync error:', e);
                alert('Xatolik: ' + e.message);
                return false;
            });
    },

    // Toggle overtime permission for a driver
    toggleOvertimePermission: (userId, allowed) => {
        const dbState = StorageService.getDB();
        const user = dbState.users.find(u => u.id === userId);
        if (user) {
            user.overtime_allowed = allowed;
            StorageService.saveDB(dbState);
        }
    },

    // Check if current time is within work hours
    isWithinWorkHours: (user) => {
        if (!user) return false;
        if (user.overtime_allowed) return true;

        const now = new Date();
        const currentHour = now.getHours();

        const settings = StorageService.getSettings();
        const startHour = parseInt(settings.default_work_start?.split(':')[0] || '8');
        const endHour = parseInt(settings.default_work_end?.split(':')[0] || '18');

        return currentHour >= startHour && currentHour < endHour;
    },

    // Check if time is night work (before 8:00 or after 18:00)
    isNightTime: (hour) => {
        return hour < 8 || hour >= 18;
    },

    // Format time with hours, minutes, seconds
    formatDetailedTime: (seconds) => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;

        if (hours > 0) {
            return `${hours} soat ${minutes} minut ${secs} sekund`;
        } else if (minutes > 0) {
            return `${minutes} minut ${secs} sekund`;
        } else {
            return `${secs} sekund`;
        }
    },

    // Calculate daily earnings with penalties
    calculateDailyEarnings: (user, date) => {
        const now = new Date(date);
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const settings = StorageService.getSettings();

        // 1. Daily salary
        const dailySalary = user.salary_base / daysInMonth;
        const secondRate = dailySalary / (8 * 3600); // Per second rate

        // 2. Find history for this date
        const history = user.work_history?.find(h => h.date === date);
        if (!history) return { dailySalary: 0, workPenalty: 0, breakPenalty: 0, actualDailySalary: 0 };

        // 3. Work time penalty (if worked less than 8 hours)
        const requiredWorkSeconds = 8 * 3600; // 28,800 seconds
        const actualWorkSeconds = (history.total_work_seconds || 0) + (history.total_loading_seconds || 0);
        const workShortfall = Math.max(0, requiredWorkSeconds - actualWorkSeconds);
        const workPenalty = workShortfall * secondRate;

        // 4. Break time penalty (if break > 1 hour)
        const allowedBreak = 3600; // 1 hour
        const actualBreak = history.total_pause_seconds || history.total_break_seconds || 0;
        const excessBreak = Math.max(0, actualBreak - allowedBreak);
        const breakPenalty = excessBreak * secondRate;

        // 5. Actual daily salary
        // Start with base daily salary, subtract penalties
        let actualDailySalary = Math.max(0, dailySalary - workPenalty - breakPenalty);

        // 6. ADD BROKEN EARNINGS (20% compensation)
        // We use the sum of breakdown_events as the source of truth to avoid
        // synchronization issues between live accumulators and admin actions.
        const breakdownEvents = history.breakdown_events || [];
        const breakdownPay = breakdownEvents.reduce((sum, e) => sum + (e.earned || 0), 0);

        if (breakdownPay > 0) {
            actualDailySalary += breakdownPay;
        }

        return {
            dailySalary,
            workPenalty,
            breakPenalty,
            actualDailySalary,
            actualWorkSeconds,
            actualBreak
        };
    },

    // ============================================
    // NEW SALARY SYSTEM EXPORTS
    // ============================================

    /**
     * Get per-second salary rates
     */
    getSecondRate: (monthly_salary, year, month) => {
        return getSecondRate(monthly_salary, year, month);
    },

    /**
     * Check late arrival
     */
    checkLateArrival: (actual_start) => {
        return checkLateArrival(actual_start);
    },

    /**
     * Check lunch overtime
     */
    checkLunchOvertime: (lunch_start, lunch_end) => {
        return checkLunchOvertime(lunch_start, lunch_end);
    },

    /**
     * Calculate daily earnings with penalties and breakdown
     */
    calculateDailyEarnings: (driver, year, month) => {
        return calculateDailyEarnings(driver, year, month);
    }
};
