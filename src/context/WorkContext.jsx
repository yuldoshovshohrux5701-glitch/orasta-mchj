import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { StorageService } from '../utils/storage';
import { calculateDistance } from '../utils/geo';
import {
    GPSSmoother,
    MovementValidator,
    MockLocationDetector,
    RoutePlausibilityScorer,
    AdaptivePollingManager
} from '../utils/gpsUtils';

const WorkContext = createContext();

export const useWork = () => useContext(WorkContext);

export const WorkProvider = ({ children }) => {
    // Initialize DB
    useEffect(() => { StorageService.init(); }, []);

    const [user, setUser] = useState(JSON.parse(localStorage.getItem('v3_user')) || null);
    const [db, setDb] = useState(StorageService.getDB());
    const [settings, setSettings] = useState(StorageService.getSettings());
    const [speed, setSpeed] = useState(0); // Reactive speed for UI
    const [gpsError, setGpsError] = useState(null); // GPS status for UI alerts

    // Refs for loop
    const speedRef = useRef(0);
    const locationRef = useRef(null);
    const lastLocationRef = useRef(null);
    const lastMovementTimeRef = useRef(Date.now());
    const userRef = useRef(user); // Important for interval to access current User state without dep cycle

    // Advanced GPS tracking components
    const gpsSmootherRef = useRef(new GPSSmoother());
    const movementValidatorRef = useRef(new MovementValidator());
    const mockDetectorRef = useRef(new MockLocationDetector());
    const routeScorerRef = useRef(new RoutePlausibilityScorer());
    const pollingManagerRef = useRef(new AdaptivePollingManager());

    // GPS quality metrics
    const gpsQualityRef = useRef({
        totalReadings: 0,
        rejectedReadings: 0,
        mockAttempts: 0,
        averageAccuracy: 0,
        fraudScore: 0
    });

    // Sync User Ref
    useEffect(() => { userRef.current = user; }, [user]);

    // Sync DB on storage event (for Admin real-time update)
    useEffect(() => {
        const handleStorage = () => {
            const newDb = StorageService.getDB();
            setDb(newDb);
            setSettings(newDb.settings);
            // Also update current user object from DB if it changed (e.g. salary update by admin)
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

    // --- Actions ---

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

    // Workflow Steps
    const arriveAtWork = (loc) => {
        // Step 1: "Ishga Keldim"
        const now = new Date().toLocaleTimeString();
        // Initialize today log if needed inside StorageService, here just update status
        const updatedUser = StorageService.updateUser(user.id, {
            status: 'arrived',
            location: loc,
            'today_log.arrived_at': now,
            'today_log.date': new Date().toLocaleDateString()
        });
        locationRef.current = loc; // Update current ref
        lastLocationRef.current = loc;
        setUser(updatedUser);
    };

    const startSession = () => {
        // Step 2: "Ishni Boshlash"
        setDriverStatus('working', { current_session: { start: Date.now(), type: 'work' } });
        lastMovementTimeRef.current = Date.now(); // Reset idle timer
    };

    const startLoading = () => {
        // Special Mode: "Yuk Ortish"
        setDriverStatus('loading', { current_session: { start: Date.now(), type: 'loading' } });
    };

    const pauseWork = () => {
        // Step 3/4: "Abet" / Pause
        setDriverStatus('paused', { current_session: null }); // Session ended, logged by interval tick? No, strict logging needed.
        // Actually, interval logs micro-segments. Pause just stops accumulation.
    };

    const endDay = () => {
        // Step 5: "Ish Tugadi"
        const now = new Date().toLocaleTimeString();
        StorageService.updateUser(user.id, {
            status: 'finished',
            'today_log.finished_at': now,
            current_session: null
        });
        logout(); // Or just stay on summary screen? For now logout to secure.
    };


    // --- GPS Tracking Engine V3.1 + V4 Shadow Mode ---
    useEffect(() => {
        // V4: We track ALL drivers if they are logged in, regardless of status (Shadow Mode)
        if (user?.role !== 'driver') return;

        // Statuses where we explicitly count work
        const isOfficialWork = ['working', 'loading'].includes(user.status);

        const geoOptions = {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        };

        const handlePosition = (pos) => {
            const { latitude, longitude, speed, accuracy, altitude, heading } = pos.coords;
            const timestamp = pos.timestamp || Date.now();

            // Update quality metrics
            gpsQualityRef.current.totalReadings++;
            gpsQualityRef.current.averageAccuracy =
                (gpsQualityRef.current.averageAccuracy * (gpsQualityRef.current.totalReadings - 1) + accuracy) /
                gpsQualityRef.current.totalReadings;

            // Clear any previous GPS error if we get a good reading
            if (gpsError) setGpsError(null);

            // === LAYER 1: MOCK LOCATION DETECTION ===
            const mockCheck = mockDetectorRef.current.detect(pos);
            if (mockCheck.isMocked) {
                console.error('🚨 MOCK GPS DETECTED!', mockCheck.flags);
                gpsQualityRef.current.mockAttempts++;
                gpsQualityRef.current.fraudScore += 20;

                // Flag in database
                StorageService.updateUser(userRef.current.id, {
                    gps_fraud_flags: (userRef.current.gps_fraud_flags || []).concat({
                        type: 'MOCK_GPS',
                        flags: mockCheck.flags,
                        time: Date.now()
                    })
                });

                gpsQualityRef.current.rejectedReadings++;
                return; // Reject this reading
            }

            // === LAYER 2: ACCURACY FILTER ===
            // Dynamic threshold: stricter when working, relaxed when idle
            const accuracyThreshold = userRef.current.status === 'working' ? 30 : 60;

            if (accuracy > accuracyThreshold) {
                console.warn(`⚠️ Weak GPS Signal: ${accuracy}m (threshold: ${accuracyThreshold}m)`);
                gpsQualityRef.current.rejectedReadings++;
                return;
            }

            // === LAYER 3: KALMAN FILTER SMOOTHING ===
            const smoothed = gpsSmootherRef.current.smooth(latitude, longitude, accuracy);
            const smoothLat = smoothed.lat;
            const smoothLng = smoothed.lng;
            const confidence = smoothed.confidence;

            console.log(`📍 GPS: [${smoothLat.toFixed(6)}, ${smoothLng.toFixed(6)}] Acc: ${accuracy}m Conf: ${(confidence * 100).toFixed(0)}%`);

            let calculatedSpeed = speed || 0;

            // === LAYER 4: MOVEMENT VALIDATION ===
            if (lastLocationRef.current) {
                const dist = calculateDistance(
                    lastLocationRef.current[0],
                    lastLocationRef.current[1],
                    smoothLat,
                    smoothLng
                );
                const timeDelta = (Date.now() - lastMovementTimeRef.current) / 1000;

                // FALLBACK SPEED CALCULATION
                // If browser doesn't report it (common), calculate from distance
                if (speed === null || speed === 0) {
                    // Stricter threshold: 5.0m noise gate (prevents jitter while stopped)
                    if (timeDelta > 0 && dist > 5.0) {
                        calculatedSpeed = dist / timeDelta;
                    } else {
                        calculatedSpeed = 0;
                    }
                } else {
                    // Force 0 if displacement is negligible (< 3.0m)
                    if (dist < 3.0) calculatedSpeed = 0;
                }

                // DYNAMIC DRIFT FILTER: Speeds below 0.8 m/s are treated as 0 (stopped)
                if (calculatedSpeed < 0.8) calculatedSpeed = 0;

                // Validate movement physics
                const validation = movementValidatorRef.current.validate(
                    calculatedSpeed,
                    dist,
                    timeDelta
                );

                if (!validation.valid) {
                    console.error('🚨 INVALID MOVEMENT!', validation.flags);
                    gpsQualityRef.current.fraudScore += 15;

                    // Log but don't crash the loop
                    gpsQualityRef.current.rejectedReadings++;
                    return;
                }

                // Update movement tracking ONLY for significant moves (>= 5.0m)
                if (dist >= 5.0) {
                    lastMovementTimeRef.current = Date.now();
                    lastLocationRef.current = [smoothLat, smoothLng];
                }
            } else {
                lastLocationRef.current = [smoothLat, smoothLng];
            }

            // === LAYER 5: ROUTE PLAUSIBILITY ===
            routeScorerRef.current.addPoint(smoothLat, smoothLng, calculatedSpeed, timestamp);
            const routeScore = routeScorerRef.current.score();

            if (routeScore.score < 50) {
                console.warn('⚠️ SUSPICIOUS ROUTE PATTERN!', routeScore.flags);
                gpsQualityRef.current.fraudScore += 10;
            }

            // Update References
            locationRef.current = [smoothLat, smoothLng];
            speedRef.current = calculatedSpeed;
            setSpeed(calculatedSpeed); // Trigger UI update

            // === DATA PERSISTENCE ===
            // Enhanced route data with quality metrics
            if (Date.now() - (userRef.current.lastRouteSave || 0) > 5000) {
                const db = StorageService.getDB();
                const uIndex = db.users.findIndex(u => u.id === userRef.current.id);

                if (uIndex >= 0) {
                    if (!db.users[uIndex].today_route) db.users[uIndex].today_route = [];

                    db.users[uIndex].today_route.push({
                        lat: smoothLat,
                        lng: smoothLng,
                        t: Date.now(),
                        s: calculatedSpeed,
                        // Enhanced data
                        acc: accuracy,
                        alt: altitude,
                        hdg: heading,
                        conf: confidence,
                        score: routeScore.score
                    });

                    // Update GPS quality summary
                    db.users[uIndex].gps_quality = {
                        totalReadings: gpsQualityRef.current.totalReadings,
                        rejectedReadings: gpsQualityRef.current.rejectedReadings,
                        rejectionRate: (gpsQualityRef.current.rejectedReadings / gpsQualityRef.current.totalReadings * 100).toFixed(1),
                        mockAttempts: gpsQualityRef.current.mockAttempts,
                        averageAccuracy: gpsQualityRef.current.averageAccuracy.toFixed(1),
                        fraudScore: gpsQualityRef.current.fraudScore,
                        lastUpdate: Date.now()
                    };

                    StorageService.saveDB(db);
                    userRef.current.lastRouteSave = Date.now();
                }
            }

            // === FRAUD ALERTS ===
            // Alert if moving but status is 'arrived' (not started work)
            if (userRef.current.status === 'arrived' && (speed || 0) > 2) {
                console.warn('🚨 ALERT: Moving without starting work!');
                StorageService.updateUser(userRef.current.id, {
                    gps_fraud_flags: (userRef.current.gps_fraud_flags || []).concat({
                        type: 'MOVING_WITHOUT_WORK',
                        speed: speed,
                        time: Date.now()
                    })
                });
            }
        };

        const handleError = (err) => {
            console.error("📡 GPS Error:", err.code, err.message);

            gpsQualityRef.current.rejectedReadings++;

            // Log error type
            const errorTypes = {
                1: 'PERMISSION_DENIED',
                2: 'POSITION_UNAVAILABLE',
                3: 'TIMEOUT'
            };

            const errorType = errorTypes[err.code] || 'UNKNOWN';
            console.error(`GPS Error Type: ${errorType}`);

            // Store error in database for admin monitoring
            StorageService.updateUser(userRef.current.id, {
                last_gps_error: {
                    type: errorType,
                    message: err.message,
                    time: Date.now()
                }
            });

            // Auto-recovery: watchPosition will automatically retry
            // Notify user with friendly message
            if (err.code === 1) {
                setGpsError("GPS Ruxsati Berilmagan! Iltimos sozlamalarda joylashuvni aniqlashga ruxsat bering.");
            } else if (err.code === 2) {
                setGpsError("GPS Signali Yo'qolgan. Ochiqroq joyga chiqing.");
            } else if (err.code === 3) {
                setGpsError("GPS Kutish Vaqti Tugadi (Timeout).");
            }
        };

        let watchId = null;
        if (navigator.geolocation) {
            watchId = navigator.geolocation.watchPosition(handlePosition, handleError, geoOptions);
        } else {
            console.error("Geolocation is not supported by this browser.");
        }

        return () => {
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        };
    }, [user?.role, user?.status]);


    // --- MAIN SALARY ENGINE LOOP (1s Tick) ---
    useEffect(() => {
        if (!user || user.role !== 'driver') return;

        const interval = setInterval(() => {
            const currentUser = userRef.current;
            if (!currentUser) return;

            const { status, salary_base } = currentUser;
            const config = StorageService.getSettings();

            // 1. Check Auto-Pause (Idle > 10 mins)
            // Only applies if 'working' (not loading, not paused)
            if (status === 'working') {
                const idleSeconds = (Date.now() - lastMovementTimeRef.current) / 1000;
                if (idleSeconds > (config.auto_pause_minutes * 60)) {
                    // Action: Auto-Pause
                    // We need to trigger this safely
                    // console.warn("Auto-pausing due to inactivity");
                    // In a real app we'd call pauseWork(), but here inside interval we need to be careful.
                    // Let's just update the User state directly via StorageService to avoid React batching issues in loop?
                    // Yes.
                    const updated = StorageService.updateUser(currentUser.id, { status: 'paused_idle' });
                    setUser(updated); // Update React state
                    return; // Skip salary calc this tick
                }
            }

            // 2. Calculate Earnings (DYNAMIC SCALE & CAP)
            const stats = StorageService.getMonthlyStats(currentUser.id);
            const targetTotal = (salary_base || 0) + (stats.totalAdjustments || 0);

            // Standardize alreadyEarned: getMonthlyStats uses work_history
            // So we subtract today's session progress if we want the "left to earn" for the month
            const alreadyEarned = stats.totalEarned || 0;
            const remainingToEarn = Math.max(0, targetTotal - alreadyEarned);

            const now = new Date();
            const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
            const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
            const remainingSeconds = remainingDays * (config.daily_hours || 8) * 3600;

            // Compute rate: what's left to earn divided by time left to earn it
            let dynamicRate = remainingSeconds > 0 ? remainingToEarn / remainingSeconds : 0;

            // SANITY CAP: Never exceed 50 UZS/sec (prevents explosions)
            if (dynamicRate > 50) dynamicRate = 50;

            let shouldEarn = false;
            if (status === 'working') {
                // STRICT MOVEMENT CHECK: Must be genuinely moving
                // 1.5 m/s = ~5.4 km/h (walking speed/slow car)
                const isMoving = speedRef.current > 1.2 || (Date.now() - lastMovementTimeRef.current < 2000);
                if (isMoving) shouldEarn = true;
            } else if (status === 'loading') {
                shouldEarn = true;
            }

            let earnedThisTick = shouldEarn ? dynamicRate : 0;

            // HARD CAP: Ensure we never exceed the targetTotal
            if (alreadyEarned + earnedThisTick > targetTotal) {
                earnedThisTick = Math.max(0, targetTotal - alreadyEarned);
            }

            // --- V4 WORK HISTORY ENHANCEMENT ---
            StorageService.logSession(currentUser.id, status, 1, earnedThisTick);

            // --- V4 FUEL CONSUMPTION LOGIC ---
            // If moving, consume fuel
            // Dist (km) = (Speed (m/s) * 1s) / 1000
            // Fuel (L) = (Dist / 100) * Consumption
            if (status === 'working' && speedRef.current > 0.5 && currentUser.vehicle) {
                const distKm = (speedRef.current) / 1000;
                const litersUsed = (distKm / 100) * (currentUser.vehicle.consumption || 12);

                // Direct update to DB to persist fuel drop
                // Optimization: In real world, batch this. Here 1s is fine for "Visual Effect"
                const db = StorageService.getDB();
                const uIndex = db.users.findIndex(u => u.id === currentUser.id);
                if (uIndex >= 0) {
                    const v = db.users[uIndex].vehicle;
                    if (v) {
                        v.fuel_level = Math.max(0, v.fuel_level - litersUsed);
                        v.total_km = (v.total_km || 0) + distKm;

                        // MAINTENANCE CHECK (V4) - Simple 5000km check
                        if (v.total_km - (v.last_to_km || 0) > 5000) {
                            // We should alert, but where? For now just flag it maybe?
                            // Let's rely on Admin Panel to check 'total_km'
                        }
                    }
                    StorageService.saveDB(db);
                }
            }

            // Sync location to DB periodically (every Tick is OK for local prototype, gives nice live effect)
            if (locationRef.current) {
                StorageService.updateUser(currentUser.id, { location: locationRef.current });
            }

            // Update local React state to show number go up
            // This is heavy? reading DB every second?
            // StorageService.logSession reads DB.
            // We should refresh 'user' from DB to show new 'today_log.total_earned'.
            const freshUser = StorageService.getDB().users.find(u => u.id === currentUser.id);
            setUser(freshUser);
        }, 1000);

        return () => clearInterval(interval);
    }, [user?.role, user?.status]); // Re-create interval if status changes


    return (
        <WorkContext.Provider value={{
            user, db, settings,
            login, logout,
            arriveAtWork, startSession, startLoading, pauseWork, endDay,
            speed,
            gpsError,
            // GPS Quality Metrics (for Admin Dashboard)
            gpsQuality: gpsQualityRef.current,
            // Debug info
            debugInfo: {
                accuracy: locationRef.current ? 'OK' : 'Waiting...',
                lastLoc: locationRef.current,
                lastDist: lastLocationRef.current && locationRef.current ? calculateDistance(lastLocationRef.current[0], lastLocationRef.current[1], locationRef.current[0], locationRef.current[1]).toFixed(2) : 0
            }
        }}>
            {children}
        </WorkContext.Provider>
    );
};
