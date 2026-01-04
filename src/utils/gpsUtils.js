/**
 * GPS Utilities Module
 * Advanced GPS processing, filtering, and anti-spoofing
 */

// Kalman Filter for GPS position smoothing
class KalmanFilter {
    constructor() {
        this.variance = -1; // P matrix
        this.processNoise = 0.005; // Slightly lower for more stability
        this.measurementNoise = 2; // Initial seed
        this.value = 0;
    }

    filter(measurement, accuracy) {
        if (this.variance < 0) {
            this.value = measurement;
            this.variance = accuracy * accuracy;
            return this.value;
        }

        // Dynamic Update: Use the actual reported accuracy to scale measurement noise
        const R = Math.max(1, accuracy * accuracy);

        // Prediction
        this.variance += this.processNoise;

        // Update
        const K = this.variance / (this.variance + R);
        this.value += K * (measurement - this.value);
        this.variance *= (1 - K);

        return this.value;
    }

    reset() {
        this.variance = -1;
    }
}

// GPS Position Smoother using Kalman filters
export class GPSSmoother {
    constructor() {
        this.latFilter = new KalmanFilter();
        this.lngFilter = new KalmanFilter();
        this.history = []; // Last N positions for averaging
        this.maxHistory = 6; // Reduced for less 'trailing' effect
    }

    smooth(lat, lng, accuracy) {
        // Apply Kalman filter
        const smoothLat = this.latFilter.filter(lat, accuracy);
        const smoothLng = this.lngFilter.filter(lng, accuracy);

        // Reset protection: If smoothed pos is too far from real pos (>100m), reset filters
        // This prevents the filter from 'pulling' the position slowly when it should jump (e.g. signal recovery)
        const R = 6371000;
        const dLat = (lat - smoothLat) * Math.PI / 180;
        const dLng = (lng - smoothLng) * Math.PI / 180;
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * Math.PI / 180) * Math.cos(smoothLat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
        const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        if (dist > 100) {
            this.reset();
            return { lat, lng, confidence: 0.5 };
        }

        // Add to history
        this.history.push({ lat: smoothLat, lng: smoothLng, time: Date.now() });
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }

        // Return weighted average (recent positions weighted more)
        let totalWeight = 0;
        let weightedLat = 0;
        let weightedLng = 0;

        this.history.forEach((pos, idx) => {
            const weight = idx + 1; // Linear weighting
            weightedLat += pos.lat * weight;
            weightedLng += pos.lng * weight;
            totalWeight += weight;
        });

        return {
            lat: weightedLat / totalWeight,
            lng: weightedLng / totalWeight,
            confidence: Math.min(this.history.length / this.maxHistory, 1)
        };
    }

    reset() {
        this.latFilter.reset();
        this.lngFilter.reset();
        this.history = [];
    }
}

// Speed and Acceleration Validator
export class MovementValidator {
    constructor() {
        this.lastSpeed = 0;
        this.lastTime = Date.now();
        this.maxVehicleSpeed = 50; // m/s (~180 km/h) - realistic max for delivery vehicles
        this.maxAcceleration = 5; // m/s² - realistic max acceleration
    }

    validate(speed, distance, timeDelta) {
        const results = {
            valid: true,
            flags: [],
            score: 100
        };

        // Check 1: Unrealistic speed
        if (speed > this.maxVehicleSpeed) {
            results.valid = false;
            results.flags.push(`SPEED_TOO_HIGH: ${speed.toFixed(1)} m/s`);
            results.score -= 50;
        }

        // Check 2: Impossible acceleration
        if (timeDelta > 0) {
            const acceleration = Math.abs(speed - this.lastSpeed) / timeDelta;
            if (acceleration > this.maxAcceleration) {
                results.valid = false;
                results.flags.push(`ACCELERATION_TOO_HIGH: ${acceleration.toFixed(2)} m/s²`);
                results.score -= 30;
            }
        }

        // Check 3: Speed-distance consistency
        if (timeDelta > 0) {
            const expectedDistance = ((speed + this.lastSpeed) / 2) * timeDelta;
            const distanceError = Math.abs(distance - expectedDistance);

            if (distanceError > 50 && timeDelta < 10) { // 50m tolerance
                results.flags.push(`DISTANCE_MISMATCH: ${distanceError.toFixed(1)}m`);
                results.score -= 20;
            }
        }

        this.lastSpeed = speed;
        this.lastTime = Date.now();

        return results;
    }

    reset() {
        this.lastSpeed = 0;
        this.lastTime = Date.now();
    }
}

// Mock Location Detector
export class MockLocationDetector {
    detect(position) {
        const flags = [];
        let isMocked = false;

        // Check if position has mocked flag (Android)
        if (position.coords.mocked === true) {
            isMocked = true;
            flags.push('ANDROID_MOCK_FLAG');
        }

        // Check for suspiciously perfect accuracy
        if (position.coords.accuracy < 1) {
            flags.push('PERFECT_ACCURACY');
            isMocked = true;
        }

        // Check for missing altitude (real GPS usually provides it)
        if (position.coords.altitude === null && position.coords.accuracy < 20) {
            flags.push('NO_ALTITUDE');
        }

        // Check for zero speed with high accuracy (suspicious)
        if (position.coords.speed === 0 && position.coords.accuracy < 5) {
            flags.push('ZERO_SPEED_HIGH_ACCURACY');
        }

        // Check timestamp consistency
        const timeDiff = Math.abs(Date.now() - position.timestamp);
        if (timeDiff > 5000) { // More than 5 seconds old
            flags.push('OLD_TIMESTAMP');
        }

        return {
            isMocked,
            flags,
            confidence: isMocked ? 0 : (flags.length === 0 ? 1 : 0.5)
        };
    }
}

// Route Plausibility Scorer
export class RoutePlausibilityScorer {
    constructor() {
        this.routeHistory = [];
        this.maxHistorySize = 50;
    }

    addPoint(lat, lng, speed, timestamp) {
        this.routeHistory.push({ lat, lng, speed, timestamp });
        if (this.routeHistory.length > this.maxHistorySize) {
            this.routeHistory.shift();
        }
    }

    score() {
        if (this.routeHistory.length < 3) {
            return { score: 100, flags: [] };
        }

        let score = 100;
        const flags = [];

        // Check for zigzag pattern (back and forth)
        let directionChanges = 0;
        for (let i = 2; i < this.routeHistory.length; i++) {
            const p1 = this.routeHistory[i - 2];
            const p2 = this.routeHistory[i - 1];
            const p3 = this.routeHistory[i];

            const bearing1 = this.calculateBearing(p1.lat, p1.lng, p2.lat, p2.lng);
            const bearing2 = this.calculateBearing(p2.lat, p2.lng, p3.lat, p3.lng);

            const bearingDiff = Math.abs(bearing1 - bearing2);
            if (bearingDiff > 150 && bearingDiff < 210) { // ~180° turn
                directionChanges++;
            }
        }

        if (directionChanges > 5) {
            flags.push('EXCESSIVE_ZIGZAG');
            score -= 30;
        }

        // Check for stationary periods with speed > 0
        let stationaryWithSpeed = 0;
        for (let i = 1; i < this.routeHistory.length; i++) {
            const p1 = this.routeHistory[i - 1];
            const p2 = this.routeHistory[i];

            const distance = this.calculateDistance(p1.lat, p1.lng, p2.lat, p2.lng);
            if (distance < 5 && p2.speed > 5) { // Not moving but speed reported
                stationaryWithSpeed++;
            }
        }

        if (stationaryWithSpeed > 3) {
            flags.push('STATIONARY_WITH_SPEED');
            score -= 20;
        }

        return { score: Math.max(0, score), flags };
    }

    calculateBearing(lat1, lng1, lat2, lng2) {
        const dLng = (lng2 - lng1) * Math.PI / 180;
        const lat1Rad = lat1 * Math.PI / 180;
        const lat2Rad = lat2 * Math.PI / 180;

        const y = Math.sin(dLng) * Math.cos(lat2Rad);
        const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) -
            Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLng);

        return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    calculateDistance(lat1, lng1, lat2, lng2) {
        const R = 6371000; // Earth radius in meters
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLng = (lng2 - lng1) * Math.PI / 180;

        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    reset() {
        this.routeHistory = [];
    }
}

// Adaptive Polling Manager
export class AdaptivePollingManager {
    constructor() {
        this.currentInterval = 1000; // Start with 1 second
        this.minInterval = 1000; // 1 second when moving
        this.maxInterval = 30000; // 30 seconds when stationary
        this.stationaryThreshold = 2; // m/s
        this.stationaryCount = 0;
    }

    getInterval(speed) {
        if (speed < this.stationaryThreshold) {
            this.stationaryCount++;
            // Gradually increase interval when stationary
            if (this.stationaryCount > 5) {
                this.currentInterval = Math.min(this.currentInterval * 1.5, this.maxInterval);
            }
        } else {
            this.stationaryCount = 0;
            this.currentInterval = this.minInterval;
        }

        return Math.round(this.currentInterval);
    }

    reset() {
        this.currentInterval = 1000;
        this.stationaryCount = 0;
    }
}
