// Initial Mock Data with V3 Schema
const DEFAULT_SETTINGS = {
    work_days_per_month: 26,
    daily_hours: 8,
    loading_max_minutes: 120, // 2 hours
    auto_pause_minutes: 10,
    min_salary_base: 1000000,
    max_salary_base: 50000000,
    fuel_price_per_liter: 12000, // UZS per liter
    public_contract: "1. ORASTA AVTO MCHJ va Haydovchi o'rtasidagi Shartnoma.\n2. Haydovchi GPS kuzatuviga rozilik beradi.\n3. Har bir ish kuni 8 soat deb hisoblanadi.\n4. Yo'l harakati qoidalariga rioya qilish shart.",
    sms_email: 'yuldoshovshohrux390@gmail.com', // Eskiz.uz email
    sms_password: 'Shohrux5701' // Eskiz.uz password
};

const DEFAULT_USERS = [
    { id: 99, name: 'Admin', role: 'admin', pin: '0000' }
];

const DB_KEY = 'orasta_v3_db';

export const StorageService = {
    // Initialize DB if empty
    init: () => {
        if (!localStorage.getItem(DB_KEY)) {
            const db = { settings: DEFAULT_SETTINGS, users: DEFAULT_USERS, logs: [] };
            localStorage.setItem(DB_KEY, JSON.stringify(db));
        }
    },

    getDB: () => {
        return JSON.parse(localStorage.getItem(DB_KEY) || '{}');
    },

    saveDB: (db) => {
        // Validation: Never save empty SMS credentials if we have defaults
        if (db.settings) {
            if (!db.settings.sms_email && DEFAULT_SETTINGS.sms_email) db.settings.sms_email = DEFAULT_SETTINGS.sms_email;
            if (!db.settings.sms_password && DEFAULT_SETTINGS.sms_password) db.settings.sms_password = DEFAULT_SETTINGS.sms_password;
        }
        localStorage.setItem(DB_KEY, JSON.stringify(db));
        // Dispatch event for cross-tab sync (Admin monitoring)
        window.dispatchEvent(new Event('storage'));
    },

    updateUser: (userId, updates) => {
        const db = StorageService.getDB();
        db.users = db.users.map(u => u.id === userId ? { ...u, ...updates } : u);
        StorageService.saveDB(db);
        return db.users.find(u => u.id === userId);
    },

    getSettings: () => {
        const db = StorageService.getDB();
        const storedSettings = db.settings || {};
        const settings = { ...DEFAULT_SETTINGS, ...storedSettings };

        // Force override if empty string in storage but has value in code
        if (!settings.sms_email && DEFAULT_SETTINGS.sms_email) settings.sms_email = DEFAULT_SETTINGS.sms_email;
        if (!settings.sms_password && DEFAULT_SETTINGS.sms_password) settings.sms_password = DEFAULT_SETTINGS.sms_password;

        return settings;
    },

    registerUser: ({ name, phone }) => {
        const db = StorageService.getDB();
        // Check if phone already exists (mock check)
        // In real app we check phone unique

        const newId = Date.now(); // Simple ID
        const newUser = {
            id: newId,
            name: name,
            role: 'driver',
            pin: phone.slice(-4), // Use last 4 digits as PIN for now or let them set it? 
            // User asked for "Sms kod kelib, keyin ro'yxatdan o'tsin". 
            // For simplicity, we can auto-generate pin or just use phone as ID. 
            // Let's stick to generating a user with defaults.
            phone: phone,
            salary_base: 3000000, // Default start salary
            status: 'idle',
            today_log: { date: new Date().toLocaleDateString(), total_earned: 0, total_seconds: 0 }
        };

        db.users.push(newUser);
        StorageService.saveDB(db);
        return newUser;
    },

    updateSettings: (newSettings) => {
        const db = StorageService.getDB();
        db.settings = { ...db.settings, ...newSettings };
        StorageService.saveDB(db);
        return db.settings;
    },

    // Log a completed session segment (e.g., worked 10 mins)
    logSession: (userId, type, seconds, earned) => {
        const db = StorageService.getDB();
        const user = db.users.find(u => u.id === userId);
        if (!user) return;

        // Reset log if new day
        const today = new Date().toLocaleDateString();
        if (user.today_log?.date !== today) {
            user.today_log = { date: today, arrived_at: null, finished_at: null, total_earned: 0, total_seconds: 0 };
        }

        user.today_log.total_earned += earned;
        user.today_log.total_seconds += seconds;

        // V4: Maintain work_history array for long-term storage
        if (!user.work_history) user.work_history = [];
        let dayHistory = user.work_history.find(h => h.date === today);
        if (!dayHistory) {
            dayHistory = {
                date: today,
                total_work_seconds: 0,
                total_break_seconds: 0,
                total_loading_seconds: 0,
                total_earned: 0
            };
            user.work_history.push(dayHistory);
        }

        // Categorize time
        if (type === 'working') {
            // Only count as work if earned > 0 (meaning they were actually moving/productive)
            if (earned > 0) {
                dayHistory.total_work_seconds += seconds;
                dayHistory.total_earned += earned;
            }
            else dayHistory.total_break_seconds += seconds; // Idle in 'working' status
        } else if (type === 'loading') {
            dayHistory.total_loading_seconds += seconds;
            dayHistory.total_earned += earned;
        } else if (type === 'paused' || type === 'paused_idle' || type === 'arrived') {
            dayHistory.total_break_seconds += seconds;
        }

        // Also save to global history logs
        db.logs.push({
            userId, type, seconds, earned, timestamp: Date.now()
        });

        // Update user in DB
        db.users = db.users.map(u => u.id === userId ? user : u);
        StorageService.saveDB(db);
    },

    // Salary Adjustment Functions
    addSalaryAdjustment: (userId, type, amount, reason) => {
        const db = StorageService.getDB();
        const userIndex = db.users.findIndex(u => u.id === userId);
        if (userIndex < 0) return false;

        const adjustment = {
            id: Date.now(),
            type, // 'add' or 'subtract'
            amount: Number(amount),
            reason: reason || (type === 'add' ? 'Bonus' : 'Chegirma'),
            date: Date.now(),
            admin_id: JSON.parse(localStorage.getItem('v3_user'))?.id || 99
        };

        if (!db.users[userIndex].salary_adjustments) {
            db.users[userIndex].salary_adjustments = [];
        }
        db.users[userIndex].salary_adjustments.push(adjustment);

        StorageService.saveDB(db);
        return adjustment;
    },

    getSalaryAdjustments: (userId) => {
        const db = StorageService.getDB();
        const user = db.users.find(u => u.id === userId);
        return user?.salary_adjustments || [];
    },

    getTotalAdjustments: (userId) => {
        const adjustments = StorageService.getSalaryAdjustments(userId);
        let total = 0;
        adjustments.forEach(a => {
            if (a.type === 'add') total += a.amount;
            else total -= a.amount;
        });
        return total;
    },

    // Work History Functions
    saveWorkSession: (userId, sessionType, startTime, endTime) => {
        const db = StorageService.getDB();
        const userIndex = db.users.findIndex(u => u.id === userId);
        if (userIndex < 0) return;

        const today = new Date().toLocaleDateString();

        if (!db.users[userIndex].work_history) {
            db.users[userIndex].work_history = [];
        }

        let todayHistory = db.users[userIndex].work_history.find(h => h.date === today);
        if (!todayHistory) {
            todayHistory = {
                date: today,
                sessions: [],
                total_work_seconds: 0,
                total_break_seconds: 0,
                total_loading_seconds: 0
            };
            db.users[userIndex].work_history.push(todayHistory);
        }

        const duration = Math.floor((endTime - startTime) / 1000);
        todayHistory.sessions.push({
            type: sessionType,
            start: startTime,
            end: endTime,
            duration
        });

        // Update totals
        if (sessionType === 'work') todayHistory.total_work_seconds += duration;
        else if (sessionType === 'break') todayHistory.total_break_seconds += duration;
        else if (sessionType === 'loading') todayHistory.total_loading_seconds += duration;

        StorageService.saveDB(db);
    },

    getWorkHistory: (userId, days = 7) => {
        const db = StorageService.getDB();
        const user = db.users.find(u => u.id === userId);
        if (!user?.work_history) return [];

        // Return last N days
        return user.work_history.slice(-days).reverse();
    },

    getMonthlyStats: (userId) => {
        const db = StorageService.getDB();
        const user = db.users.find(u => u.id === userId);
        if (!user) return { totalEarned: 0, totalAdjustments: 0 };

        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        // Sum earned from history
        const totalEarned = (user.work_history || []).reduce((sum, h) => {
            const hDate = new Date(h.date);
            if (hDate.getMonth() === currentMonth && hDate.getFullYear() === currentYear) {
                return sum + (h.total_earned || 0);
            }
            return sum;
        }, 0);

        // Sum adjustments
        const totalAdjustments = (user.salary_adjustments || []).reduce((sum, a) => {
            const aDate = new Date(a.date);
            if (aDate.getMonth() === currentMonth && aDate.getFullYear() === currentYear) {
                return sum + (a.type === 'add' ? a.amount : -a.amount);
            }
            return sum;
        }, 0);

        return { totalEarned, totalAdjustments };
    },

    clearDB: () => {
        localStorage.removeItem(DB_KEY);
        localStorage.removeItem('v3_user');
        window.location.reload();
    }
};
