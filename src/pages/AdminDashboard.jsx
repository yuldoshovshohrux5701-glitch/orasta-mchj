import { useState, useEffect } from 'react';
import { useWork } from '../context/WorkContext';
import { useTheme } from '../context/ThemeContext';
import { StorageService } from '../utils/storage';
import { DollarSign, Clock, Search, Settings, Users, FileText, RefreshCw, LogOut, Trash2, TrendingUp, TrendingDown, CheckCircle, UserPlus, Wrench, Map, MapPin, Sun, Moon, Zap } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

const formatCurrency = (val) => (val || 0).toLocaleString() + ' UZS';
const formatTime = (secs) => {
    const s = secs || 0;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}h ${m}m`;
};

// Calculate live duration for active sessions
const getLiveDuration = (driver) => {
    if (!driver) return 0;

    // Get stored seconds from today_log
    const storedSeconds = driver.today_log?.total_seconds || 0;

    // If driver is working or loading, add live elapsed time
    if (['working', 'loading'].includes(driver.status) && driver.current_session?.start) {
        // Use last_sync if available (for offline session recovery), otherwise use start
        const referenceTime = driver.current_session.last_sync || driver.current_session.start;
        const elapsedMs = Date.now() - referenceTime;
        const elapsedSeconds = Math.floor(elapsedMs / 1000);
        return storedSeconds + elapsedSeconds;
    }

    return storedSeconds;
};

// Calculate live night work duration
const getLiveNightWorkDuration = (driver) => {
    if (!driver) return 0;

    // Get stored night work seconds
    const storedNightSeconds = driver.today_log?.night_work_seconds || 0;

    // If driver is working or loading during night hours, add live elapsed time
    if (['working', 'loading'].includes(driver.status) && driver.current_session?.start) {
        const currentHour = new Date().getHours();
        const isNight = StorageService.isNightTime(currentHour);

        if (isNight) {
            // Use last_sync if available, otherwise use start
            const referenceTime = driver.current_session.last_sync || driver.current_session.start;
            const elapsedMs = Date.now() - referenceTime;
            const elapsedSeconds = Math.floor(elapsedMs / 1000);
            return storedNightSeconds + elapsedSeconds;
        }
    }

    return storedNightSeconds;
};

// Calculate live breakdown duration and compensation
const getLiveBreakdown = (driver) => {
    if (!driver) return { seconds: 0, earnings: 0 };

    // Get stored breakdown data
    const storedSeconds = driver.today_log?.total_broken_seconds || 0;
    const storedEarnings = driver.today_log?.total_broken_earnings || 0;

    // If driver is currently in broken status, add live elapsed time
    if (driver.status === 'broken' && driver.current_breakdown_start) {
        const elapsedMs = Date.now() - driver.current_breakdown_start;
        const elapsedSeconds = Math.floor(elapsedMs / 1000);

        // CRITICAL: Only calculate compensation if currently within work hours (8:00-18:00)
        const currentHour = new Date().getHours();
        const isWorkHours = currentHour >= 8 && currentHour < 18;

        let liveBreakdownEarnings = 0; // Breakdown compensation is now 0% as per user request

        return {
            seconds: storedSeconds + elapsedSeconds,
            earnings: storedEarnings + liveBreakdownEarnings
        };
    }

    return { seconds: storedSeconds, earnings: storedEarnings };
};

// Calculate live earnings for active sessions
const getLiveEarnings = (driver, settings) => {
    if (!driver) return 0;

    // Get stored earnings
    const storedEarnings = driver.today_log?.total_earned || 0;

    // If driver is working or loading, calculate additional earnings
    if (['working', 'loading'].includes(driver.status) && driver.current_session?.start) {
        // Use last_sync if available (for offline session recovery), otherwise use start
        const referenceTime = driver.current_session.last_sync || driver.current_session.start;
        const elapsedMs = Date.now() - referenceTime;
        const elapsedSeconds = Math.floor(elapsedMs / 1000);

        // Check if it's night time - no payment during night work
        const currentHour = new Date().getHours();
        const isNight = StorageService.isNightTime(currentHour);

        // Only calculate earnings during day hours (8:00-18:00)
        if (isNight) {
            return storedEarnings; // No additional earnings during night work
        }

        // NEW SALARY SYSTEM: Daily salary based on worked days
        const now = new Date();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const dailySalary = driver.salary_base / daysInMonth;
        const secondRate = dailySalary / (8 * 3600);

        const additionalEarnings = elapsedSeconds * secondRate;

        // Cap at daily salary
        if (storedEarnings + additionalEarnings > dailySalary) {
            return dailySalary;
        }

        return storedEarnings + additionalEarnings;
    }

    return storedEarnings;
};

export default function AdminDashboard() {
    const { user, logout } = useWork();
    const { themeMode, setThemeMode } = useTheme();
    const [activeTab, setActiveTab] = useState('list'); // list | history | settings | legal
    const [editingUser, setEditingUser] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [db, setDb] = useState(StorageService.getDB());
    const [editingSalary, setEditingSalary] = useState({}); // Track editing state per driver
    const [settings, setSettings] = useState(StorageService.getSettings());
    const [pinForm, setPinForm] = useState({ current: '', next: '', repeat: '' });
    const [pinSaving, setPinSaving] = useState(false);

    const handleChangePin = async (e) => {
        e.preventDefault();
        if (pinForm.next !== pinForm.repeat) {
            alert('Yangi PIN kodlar bir xil emas.');
            return;
        }
        setPinSaving(true);
        const error = await StorageService.changeAdminPin(user.id, pinForm.current, pinForm.next);
        setPinSaving(false);
        if (error) {
            alert(error);
            return;
        }
        setPinForm({ current: '', next: '', repeat: '' });
        alert('PIN kod almashtirildi!');
    };

    // Fix Leaflet Marker Icon
    useEffect(() => {
        delete L.Icon.Default.prototype._getIconUrl;
        L.Icon.Default.mergeOptions({
            iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
            iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
        });
    }, []);

    // Listen to db_sync event AND force update every second
    useEffect(() => {
        const handleUpdate = () => {
            setDb(StorageService.getDB());
            setSettings(StorageService.getSettings());
        };

        window.addEventListener('db_sync', handleUpdate);

        const interval = setInterval(handleUpdate, 1000);

        return () => {
            window.removeEventListener('db_sync', handleUpdate);
            clearInterval(interval);
        };
    }, []);

    if (!user || user.role !== 'admin') {
        setTimeout(() => window.location.href = '/', 100);
        return <div className="p-4 text-center">Ruxsat yo'q...</div>;
    }

    const drivers = db.users.filter(u => u.role === 'driver');
    const filteredDrivers = drivers.filter(d =>
        d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        d.phone.includes(searchTerm)
    );

    const totalLoads = drivers.reduce((sum, d) => sum + (d.today_log?.total_loads || 0), 0);
    const totalEarned = drivers.reduce((sum, d) => sum + getLiveEarnings(d, settings), 0);
    const activeNow = drivers.filter(u => ['working', 'loading'].includes(u.status)).length;

    const getStatusColor = (status) => {
        switch (status) {
            case 'working': return '#10B981';
            case 'loading': return '#3B82F6';
            case 'paused': return '#F59E0B';
            case 'finished': return '#6366F1';
            case 'broken': return '#EF4444';
            default: return '#9CA3AF';
        }
    };

    return (
        <div className="admin-container">

            {/* Glass Header */}
            <div className="glass-header" style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '1.25rem',
                marginBottom: '1.5rem'
            }}>
                <div>
                    <h1 style={{
                        fontSize: '1.5rem',
                        fontWeight: '800',
                        background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        marginBottom: '0.25rem'
                    }}>
                        Boshqaruv Paneli
                    </h1>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Admin Dashboard</div>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    {/* Theme Toggle Buttons */}
                    <div style={{ display: 'flex', gap: '0.5rem', marginRight: '0.5rem' }}>
                        <button
                            onClick={() => setThemeMode('auto')}
                            className="btn btn-outline"
                            title="Avto rejim"
                            style={{
                                background: themeMode === 'auto' ? 'var(--accent-primary)' : 'transparent',
                                color: themeMode === 'auto' ? '#fff' : 'var(--text-secondary)',
                                borderColor: themeMode === 'auto' ? 'var(--accent-primary)' : 'var(--glass-border)',
                                padding: '0.5rem 0.75rem',
                                minWidth: 'auto'
                            }}
                        >
                            <Zap size={16} />
                        </button>
                        <button
                            onClick={() => setThemeMode('light')}
                            className="btn btn-outline"
                            title="Yorqin rejim"
                            style={{
                                background: themeMode === 'light' ? 'var(--accent-warning)' : 'transparent',
                                color: themeMode === 'light' ? '#fff' : 'var(--text-secondary)',
                                borderColor: themeMode === 'light' ? 'var(--accent-warning)' : 'var(--glass-border)',
                                padding: '0.5rem 0.75rem',
                                minWidth: 'auto'
                            }}
                        >
                            <Sun size={16} />
                        </button>
                        <button
                            onClick={() => setThemeMode('dark')}
                            className="btn btn-outline"
                            title="Qorong'i rejim"
                            style={{
                                background: themeMode === 'dark' ? 'var(--accent-secondary)' : 'transparent',
                                color: themeMode === 'dark' ? '#fff' : 'var(--text-secondary)',
                                borderColor: themeMode === 'dark' ? 'var(--accent-secondary)' : 'var(--glass-border)',
                                padding: '0.5rem 0.75rem',
                                minWidth: 'auto'
                            }}
                        >
                            <Moon size={16} />
                        </button>
                    </div>

                    <button onClick={() => window.location.reload()} className="btn btn-outline glow" title="Yangilash">
                        <RefreshCw size={18} />
                    </button>
                    <button onClick={logout} className="btn btn-outline" style={{
                        background: 'rgba(239, 68, 68, 0.1)',
                        borderColor: 'var(--accent-danger)',
                        color: 'var(--accent-danger)'
                    }}>
                        <LogOut size={18} /> Chiqish
                    </button>
                </div>
            </div>

            {/* Top Stats - Glass Cards */}
            <div style={{
                padding: '0 1.5rem',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '1.25rem',
                marginBottom: '1.5rem'
            }}>
                <div className="card" style={{
                    padding: '1.5rem',
                    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.1) 100%)',
                    borderColor: 'rgba(16, 185, 129, 0.3)',
                    boxShadow: '0 8px 32px rgba(16, 185, 129, 0.2)'
                }}>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Faol Haydovchilar</div>
                    <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--accent-success)' }}>
                        {activeNow} <span style={{ fontSize: '1.25rem' }}>/ {drivers.length}</span>
                    </div>
                </div>
                <div className="card" style={{
                    padding: '1.5rem',
                    background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(29, 78, 216, 0.1) 100%)',
                    borderColor: 'rgba(59, 130, 246, 0.3)',
                    boxShadow: '0 8px 32px rgba(59, 130, 246, 0.2)'
                }}>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Jami Yuklar (Bugun)</div>
                    <div style={{ fontSize: '2rem', fontWeight: '800', color: '#60a5fa' }}>
                        {totalLoads} <span style={{ fontSize: '1rem' }}>ta</span>
                    </div>
                </div>
                <div className="card" style={{
                    padding: '1.5rem',
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(217, 119, 6, 0.1) 100%)',
                    borderColor: 'rgba(245, 158, 11, 0.3)',
                    boxShadow: '0 8px 32px rgba(245, 158, 11, 0.2)'
                }}>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Jami To'lovlar (Bugun)</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--accent-warning)' }}>{formatCurrency(totalEarned)}</div>
                </div>
            </div>

            {/* Tabs */}
            <div style={{ padding: '0 1rem', display: 'flex', gap: '8px', overflowX: 'auto', marginBottom: '1rem' }}>
                {[
                    { id: 'list', label: 'Ro\'yxat', icon: Users },
                    { id: 'map', label: 'Xarita', icon: Map },
                    { id: 'history', label: 'Tarix', icon: Clock },
                    { id: 'settings', label: 'Sozlamalar', icon: Settings },
                    { id: 'legal', label: 'Shartnoma', icon: FileText }
                ].map(t => (
                    <button
                        key={t.id}
                        onClick={() => setActiveTab(t.id)}
                        className={`btn ${activeTab === t.id ? 'btn-primary' : 'btn-outline'}`}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                    >
                        <t.icon size={16} /> {t.label}
                    </button>
                ))}
            </div>

            {/* Content */}
            <div style={{ flex: 1, padding: '0 1rem 2rem' }}>

                {activeTab === 'map' && (
                    <div className="fade-in">
                        <div className="card" style={{ padding: 0, height: 'calc(100vh - 300px)', overflow: 'hidden', position: 'relative' }}>
                            <MapContainer
                                center={[41.2995, 69.2401]}
                                zoom={12}
                                style={{ height: '100%', width: '100%', zIndex: 0 }}
                            >
                                <TileLayer
                                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                    attribution='&copy; OSM'
                                />
                                {drivers.map(d => {
                                    if (!d.location?.lat) return null;
                                    // Status color mapping
                                    const statusColor =
                                        d.status === 'working' ? '#10B981' :
                                            d.status === 'broken' ? '#EF4444' :
                                                d.status === 'loading' ? '#3B82F6' : '#9CA3AF';

                                    // Custom Truck Icon (Detailed Top-Down)
                                    // Facing UP (North) for correct rotation
                                    const truckIcon = L.divIcon({
                                        className: 'custom-icon',
                                        html: `<div style="
                                            transform: rotate(${d.location.heading || 0}deg);
                                            filter: drop-shadow(0px 4px 4px rgba(0,0,0,0.4));
                                            width: 40px; 
                                            height: 60px;
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                        ">
                                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 200" width="40" height="80" preserveAspectRatio="xMidYMid meet">
                                                <!-- Trailer (Full Status Color) -->
                                                <rect x="10" y="60" width="80" height="130" rx="5" fill="${statusColor}" stroke="white" stroke-width="2" />
                                                <!-- Roof detail (Lighter/White overlay) -->
                                                <rect x="20" y="70" width="60" height="110" fill="rgba(255,255,255,0.3)" /> 
                                                
                                                <!-- Connection -->
                                                <rect x="40" y="50" width="20" height="15" fill="#374151" />
                                                
                                                <!-- Cabin (Status Color) -->
                                                <path d="M 15 50 L 85 50 L 85 15 Q 85 5 75 5 L 25 5 Q 15 5 15 15 Z" fill="${statusColor}" stroke="white" stroke-width="2" />
                                                
                                                <!-- Windshield -->
                                                <path d="M 20 15 L 80 15 L 75 35 L 25 35 Z" fill="#60A5FA" opacity="0.8" />
                                                
                                                <!-- Headlights -->
                                                <circle cx="15" cy="5" r="3" fill="#FBBF24" />
                                                <circle cx="85" cy="5" r="3" fill="#FBBF24" />
                                                
                                                <!-- Side Mirrors -->
                                                <rect x="2" y="20" width="10" height="15" rx="2" fill="${statusColor}" stroke="white" />
                                                <rect x="88" y="20" width="10" height="15" rx="2" fill="${statusColor}" stroke="white" />
                                            </svg>
                                        </div>`,
                                        iconSize: [40, 80],
                                        iconAnchor: [20, 40], // Center of the truck
                                        popupAnchor: [0, -40]
                                    });

                                    return (
                                        <Marker key={d.id} position={[d.location.lat, d.location.lng]} icon={truckIcon}>
                                            <Popup>
                                                <div style={{ minWidth: '150px' }}>
                                                    <strong>{d.name}</strong><br />
                                                    <span style={{ color: statusColor, fontWeight: 'bold' }}>{d.status.toUpperCase()}</span><br />
                                                    {d.phone}<br />
                                                    <span style={{ fontSize: '0.8em', color: '#666' }}>
                                                        {new Date(d.location.timestamp).toLocaleTimeString()}
                                                    </span>
                                                </div>
                                            </Popup>
                                        </Marker>
                                    );
                                })}
                            </MapContainer>
                            <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 1000, background: 'white', padding: '10px', borderRadius: '5px', boxShadow: '0 0 10px rgba(0,0,0,0.2)', color: '#000' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>Shartli belgilar</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 10, height: 10, background: 'green' }}></div> Ishda</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 10, height: 10, background: 'blue' }}></div> Yuklanmoqda</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 10, height: 10, background: 'red' }}></div> Buzilgan</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 10, height: 10, background: 'gray' }}></div> Ishlamayapti</div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'list' && (
                    <div className="fade-in">
                        <div style={{ marginBottom: '1rem', display: 'flex', gap: '1rem' }}>
                            <div style={{ flex: 1, position: 'relative' }}>
                                <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#999' }} />
                                <input
                                    type="text"
                                    placeholder="Ism yoki telefon bo'yicha qidirish..."
                                    className="input"
                                    style={{ paddingLeft: '40px', width: '100%' }}
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <button className="btn btn-primary" onClick={() => {
                                const name = prompt("Ism:");
                                const phone = prompt("Telefon:");
                                const pin = prompt("PIN:");
                                if (name && phone && pin) {
                                    StorageService.registerUser({ name, phone, pin });
                                    setDb(StorageService.getDB());
                                }
                            }}>
                                <UserPlus size={18} className="mr-2" /> Qo'shish
                            </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                            {filteredDrivers.map(d => (
                                <div key={d.id} className="card" style={{ padding: '1rem', borderLeft: `5px solid ${getStatusColor(d.status)}` }}>
                                    <div className="flex-between" style={{ marginBottom: '1rem' }}>
                                        <div>
                                            <div style={{ fontWeight: '700', fontSize: '1rem', color: 'var(--text-primary)' }}>{d.name}</div>
                                            <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{d.phone}</div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: getStatusColor(d.status) }}>
                                                {d.status === 'broken' ? 'MASHINA BUZUQ' : d.status.toUpperCase()}
                                            </div>
                                            <div style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)' }}>{formatCurrency(getLiveEarnings(d, settings))}</div>
                                        </div>
                                    </div>

                                    {/* Today's Work Summary - Dark Glass */}
                                    {d.today_log && (
                                        <div style={{
                                            background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(29, 78, 216, 0.1) 100%)',
                                            backdropFilter: 'blur(8px)',
                                            padding: '1rem',
                                            borderRadius: '12px',
                                            marginBottom: '1rem',
                                            border: '1px solid rgba(59, 130, 246, 0.3)'
                                        }}>
                                            <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#60a5fa', marginBottom: '0.75rem' }}>
                                                Bugungi Ish Hisoboti
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                                                <div>
                                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Sana</div>
                                                    <div style={{ fontWeight: '700', color: '#60a5fa' }}>{d.today_log.date}</div>
                                                </div>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Ish Vaqti</div>
                                                    <div style={{ fontWeight: '700', color: '#60a5fa' }}>{formatTime(getLiveDuration(d))}</div>
                                                </div>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Yuklar</div>
                                                    <div style={{ fontWeight: '700', color: '#60a5fa' }}>{d.today_log.total_loads || 0} ta</div>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Daromad</div>
                                                    <div style={{ fontWeight: '700', color: 'var(--accent-success)' }}>{formatCurrency(getLiveEarnings(d, settings))}</div>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Breakdown Status - Show if broken or has history */}
                                    {d.today_log?.total_broken_seconds > 0 && (
                                        <div style={{
                                            background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(185, 28, 28, 0.1) 100%)',
                                            backdropFilter: 'blur(8px)',
                                            padding: '0.875rem',
                                            borderRadius: '8px',
                                            border: '1px solid rgba(239, 68, 68, 0.3)',
                                            marginBottom: '1rem',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <Wrench size={18} className="text-red-500" />
                                                <div>
                                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Buzilishlar</div>
                                                    <div style={{ fontWeight: '700', color: '#F87171' }}>{formatTime(getLiveBreakdown(d).seconds)}</div>
                                                </div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Kompensatsiya</div>
                                                <div style={{ fontWeight: '700', color: '#F87171' }}>{formatCurrency(getLiveBreakdown(d).earnings)}</div>
                                            </div>
                                        </div>
                                    )}


                                    {/* Monthly Salary Input - Dark Glass */}
                                    <div style={{
                                        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.2) 0%, rgba(79, 70, 229, 0.1) 100%)',
                                        backdropFilter: 'blur(8px)',
                                        padding: '1rem',
                                        borderRadius: '12px',
                                        border: '1px solid rgba(99, 102, 241, 0.4)',
                                        marginBottom: '1rem'
                                    }}>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                                            💰 Oylik Maosh
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                pattern="[0-9]*"
                                                value={editingSalary[d.id] !== undefined ? editingSalary[d.id] : (d.monthly_salary || 5000000)}
                                                onChange={(e) => {
                                                    const value = e.target.value.replace(/\D/g, ''); // Only numbers
                                                    setEditingSalary({ ...editingSalary, [d.id]: value });
                                                }}
                                                onBlur={(e) => {
                                                    const value = e.target.value.replace(/\D/g, '');
                                                    const newSalary = Number(value);
                                                    if (newSalary > 0) {
                                                        StorageService.updateUser(d.id, { monthly_salary: newSalary });
                                                        setDb(StorageService.getDB());
                                                        setEditingSalary({ ...editingSalary, [d.id]: undefined });
                                                    } else {
                                                        // Reset to original value if invalid
                                                        setEditingSalary({ ...editingSalary, [d.id]: undefined });
                                                    }
                                                }}
                                                placeholder="Oylik maoshni kiriting"
                                                style={{
                                                    flex: 1,
                                                    padding: '0.75rem',
                                                    borderRadius: '8px',
                                                    border: '2px solid rgba(99, 102, 241, 0.4)',
                                                    background: 'rgba(30, 41, 59, 0.5)',
                                                    color: 'var(--text-primary)',
                                                    fontSize: '1rem',
                                                    fontWeight: '700',
                                                    outline: 'none',
                                                    cursor: 'text',
                                                    transition: 'all 0.2s ease'
                                                }}
                                                onFocus={(e) => {
                                                    e.target.style.border = '2px solid rgba(99, 102, 241, 0.8)';
                                                    e.target.style.background = 'rgba(30, 41, 59, 0.8)';
                                                }}
                                            />
                                            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)', minWidth: '35px' }}>UZS</span>
                                        </div>
                                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                            Kunlik: {formatCurrency(Math.floor((d.monthly_salary || 5000000) / new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()))}
                                        </div>
                                        {editingSalary[d.id] !== undefined && (
                                            <button
                                                onClick={() => {
                                                    const value = String(editingSalary[d.id]).replace(/\D/g, '');
                                                    const newSalary = Number(value);
                                                    if (newSalary > 0) {
                                                        StorageService.updateUser(d.id, { monthly_salary: newSalary });
                                                        setDb(StorageService.getDB());
                                                        setEditingSalary({ ...editingSalary, [d.id]: undefined });
                                                    } else {
                                                        alert('Maosh 0 dan katta bo\'lishi kerak!');
                                                    }
                                                }}
                                                style={{
                                                    width: '100%',
                                                    marginTop: '0.75rem',
                                                    padding: '0.75rem',
                                                    borderRadius: '8px',
                                                    border: 'none',
                                                    background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                                                    color: 'white',
                                                    fontSize: '0.9rem',
                                                    fontWeight: '700',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s ease',
                                                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.target.style.transform = 'translateY(-2px)';
                                                    e.target.style.boxShadow = '0 6px 16px rgba(16, 185, 129, 0.4)';
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.target.style.transform = 'translateY(0)';
                                                    e.target.style.boxShadow = '0 4px 12px rgba(16, 185, 129, 0.3)';
                                                }}
                                            >
                                                ✓ O'zgarishni Saqlash
                                            </button>
                                        )}
                                    </div>


                                    {/* Day and Night Work Display - Dark Glass */}
                                    <div style={{
                                        display: 'grid',
                                        gridTemplateColumns: '1fr 1fr',
                                        gap: '0.75rem',
                                        fontSize: '0.75rem',
                                        marginBottom: '1rem'
                                    }}>
                                        <div style={{
                                            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(217, 119, 6, 0.1) 100%)',
                                            backdropFilter: 'blur(8px)',
                                            padding: '0.875rem',
                                            borderRadius: '8px',
                                            border: '1px solid rgba(245, 158, 11, 0.3)'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                                <span style={{ fontSize: '1.25rem' }}>🌞</span>
                                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>Kunduzgi ish</span>
                                            </div>
                                            <div style={{ fontWeight: '700', color: 'var(--accent-warning)', fontSize: '1rem' }}>
                                                {formatTime(getLiveDuration(d))}
                                            </div>
                                            <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                {d.today_log?.total_loads || 0} ta yuk
                                            </div>
                                        </div>

                                        <div style={{
                                            background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.4) 0%, rgba(15, 23, 42, 0.2) 100%)',
                                            backdropFilter: 'blur(8px)',
                                            padding: '0.875rem',
                                            borderRadius: '8px',
                                            border: '1px solid rgba(51, 65, 85, 0.5)'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                                <span style={{ fontSize: '1.25rem' }}>🌙</span>
                                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>Tungi ish</span>
                                            </div>
                                            <div style={{ fontWeight: 'bold', color: '#CBD5E1', fontSize: '0.9rem' }}>
                                                {getLiveNightWorkDuration(d) > 0
                                                    ? StorageService.formatDetailedTime(getLiveNightWorkDuration(d))
                                                    : '0 sekund'
                                                }
                                            </div>
                                            <div style={{ marginTop: '0.25rem', fontSize: '0.7rem', color: '#94A3B8', opacity: 0.8 }}>
                                                Faqat vaqt
                                            </div>
                                        </div>
                                    </div>

                                    {/* Overtime Permission - Dark Glass */}
                                    <div style={{
                                        padding: '1rem',
                                        background: d.overtime_allowed
                                            ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(29, 78, 216, 0.1) 100%)'
                                            : 'linear-gradient(135deg, rgba(100, 116, 139, 0.15) 0%, rgba(71, 85, 105, 0.1) 100%)',
                                        backdropFilter: 'blur(8px)',
                                        borderRadius: '12px',
                                        border: d.overtime_allowed
                                            ? '1px solid rgba(59, 130, 246, 0.4)'
                                            : '1px solid var(--glass-border)'
                                    }}>
                                        <label style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.75rem',
                                            fontSize: '0.875rem',
                                            cursor: 'pointer',
                                            userSelect: 'none'
                                        }}>
                                            <input
                                                type="checkbox"
                                                checked={d.overtime_allowed || false}
                                                onChange={(e) => {
                                                    StorageService.toggleOvertimePermission(d.id, e.target.checked);
                                                    setDb(StorageService.getDB());
                                                }}
                                                style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                                            />
                                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>Overtime ruxsati</span>
                                            {d.overtime_allowed && (
                                                <span style={{
                                                    marginLeft: 'auto',
                                                    color: 'var(--accent-success)',
                                                    fontSize: '0.8rem',
                                                    fontWeight: '700'
                                                }}>
                                                    ✓ Faol
                                                </span>
                                            )}
                                        </label>
                                        {d.overtime_allowed && (
                                            <div style={{
                                                marginTop: '0.5rem',
                                                fontSize: '0.75rem',
                                                color: '#60a5fa',
                                                paddingLeft: '2rem'
                                            }}>
                                                Istalgan vaqtda ishlashi mumkin
                                            </div>
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.7rem', color: d.status === 'broken' ? '#10B981' : '#F59E0B', borderColor: d.status === 'broken' ? '#10B981' : '#F59E0B' }} onClick={() => {
                                            if (d.status === 'broken') {
                                                if (confirm("Mashina tuzatildimi? Holatni 'working'ga o'tkazasizmi?")) {
                                                    // Resolve logic
                                                    const start = d.current_breakdown_start || Date.now();
                                                    const end = Date.now();
                                                    const duration = Math.floor((end - start) / 1000);

                                                    const breakdownEarnings = 0; // Compensation removed as per user request

                                                    // Ensure today_log is for TODAY
                                                    let todayLog = d.today_log || {};
                                                    if (todayLog.date !== todayStr) {
                                                        todayLog = {
                                                            date: todayStr,
                                                            total_earned: 0,
                                                            total_seconds: 0,
                                                            total_loads: 0,
                                                            total_broken_seconds: 0,
                                                            total_broken_earnings: 0,
                                                            breakdown_events: []
                                                        };
                                                    }

                                                    const newEvents = [...(todayLog.breakdown_events || []), { start, end, duration, earned: breakdownEarnings }];

                                                    // Sync to work_history (find history for today)
                                                    let userRef = StorageService.getDB().users.find(u => u.id === d.id);
                                                    if (!userRef.work_history) userRef.work_history = [];
                                                    let historyEntry = userRef.work_history.find(h => h.date === todayStr);

                                                    if (!historyEntry) {
                                                        historyEntry = { date: todayStr, total_work_seconds: 0, breakdown_events: [] };
                                                        userRef.work_history.push(historyEntry);
                                                    }
                                                    if (!historyEntry.breakdown_events) historyEntry.breakdown_events = [];
                                                    historyEntry.breakdown_events.push({ start, end, duration, earned: breakdownEarnings });

                                                    StorageService.updateUser(d.id, {
                                                        status: 'working',
                                                        current_breakdown_start: null,
                                                        today_log: { ...todayLog, breakdown_events: newEvents },
                                                        work_history: userRef.work_history,
                                                        current_session: { start: Date.now(), type: 'work', last_sync: Date.now() }
                                                    });
                                                    setDb(StorageService.getDB());
                                                }
                                            } else {
                                                if (confirm("Admin sifatida mashinani BUZUQ deb belgilaysizmi?")) {
                                                    StorageService.updateUser(d.id, {
                                                        status: 'broken',
                                                        current_breakdown_start: Date.now(),
                                                        current_session: { start: Date.now(), type: 'broken', last_sync: Date.now() }
                                                    });
                                                    setDb(StorageService.getDB());
                                                }
                                            }
                                        }}>
                                            <Wrench size={14} className="mr-1" /> {d.status === 'broken' ? 'Tuzatildi' : 'Buzildi'}
                                        </button>
                                        <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.7rem' }} onClick={() => {
                                            const amount = prompt("Bonus/Jarima summasi (ayirish uchun - ishorasi bilan):");
                                            const reason = prompt("Sabab:");
                                            if (amount && reason) {
                                                const type = Number(amount) > 0 ? 'add' : 'subtract';
                                                StorageService.addSalaryAdjustment(d.id, type, Math.abs(Number(amount)), reason);
                                                setDb(StorageService.getDB());
                                            }
                                        }}>
                                            Bonus/Jarima
                                        </button>
                                        <button className="btn btn-outline" style={{ padding: '8px', color: '#EF4444' }} onClick={() => {
                                            if (confirm(`${d.name}ni o'chirmoqchimisiz?`)) {
                                                StorageService.deleteUser(d.id);
                                                setDb(StorageService.getDB());
                                            }
                                        }}>
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'history' && (
                    <div className="fade-in">
                        <div className="card" style={{ padding: '1.5rem' }}>
                            <h3 style={{ fontWeight: '700', fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '1.5rem' }}>Umumiy Ish Tarixi</h3>
                            <div className="flex-col" style={{ gap: '2rem' }}>
                                {drivers.map(d => (
                                    <div key={d.id} style={{
                                        borderBottom: '1px solid var(--glass-border)',
                                        paddingBottom: '1.5rem'
                                    }}>
                                        <div style={{
                                            fontWeight: '700',
                                            fontSize: '1.1rem',
                                            color: 'var(--text-primary)',
                                            marginBottom: '1rem'
                                        }}>{d.name}</div>

                                        {/* Work History Table - Dark Glass */}
                                        <div style={{ overflowX: 'auto', marginBottom: '1rem' }}>
                                            <table style={{
                                                width: '100%',
                                                fontSize: '0.875rem',
                                                textAlign: 'left',
                                                borderCollapse: 'collapse'
                                            }}>
                                                <thead>
                                                    <tr style={{
                                                        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(139, 92, 246, 0.1) 100%)',
                                                        borderBottom: '2px solid var(--glass-border)'
                                                    }}>
                                                        <th style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Sana</th>
                                                        <th style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>🌞 Kunduzgi</th>
                                                        <th style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Tungi</th>
                                                        <th style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Buzilish</th>
                                                        <th style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Yuklar</th>
                                                        <th style={{ padding: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Daromad</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(d.work_history || []).slice(-10).reverse().map((h, i) => (
                                                        <tr key={i} style={{
                                                            borderBottom: '1px solid rgba(255, 255, 255, 0.05)'
                                                        }}>
                                                            <td style={{ padding: '12px', color: 'var(--text-primary)' }}>{h.date}</td>
                                                            <td style={{ padding: '12px', color: 'var(--accent-warning)' }}>{formatTime(h.total_work_seconds)}</td>
                                                            <td style={{
                                                                padding: '12px',
                                                                color: h.night_work_seconds > 0 ? 'var(--text-secondary)' : 'var(--text-muted)'
                                                            }}>
                                                                {h.night_work_seconds > 0 ? StorageService.formatDetailedTime(h.night_work_seconds) : '-'}
                                                            </td>
                                                            <td style={{ padding: '12px', color: '#EF4444' }}>
                                                                {h.total_broken_seconds > 0 ? formatTime(h.total_broken_seconds) : '-'}
                                                            </td>
                                                            <td style={{ padding: '12px', color: 'var(--text-primary)' }}>{h.total_loads || 0} ta</td>
                                                            <td style={{
                                                                padding: '12px',
                                                                fontWeight: '700',
                                                                color: 'var(--accent-success)'
                                                            }}>{formatCurrency(h.total_earned)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Salary Adjustments - Enhanced Design */}
                                        {d.salary_adjustments && d.salary_adjustments.length > 0 && (
                                            <div style={{
                                                marginTop: '1.5rem',
                                                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(139, 92, 246, 0.05) 100%)',
                                                backdropFilter: 'blur(8px)',
                                                padding: '1rem',
                                                borderRadius: '12px',
                                                border: '1px solid rgba(99, 102, 241, 0.2)'
                                            }}>
                                                <div style={{
                                                    fontSize: '0.9rem',
                                                    fontWeight: '700',
                                                    marginBottom: '0.75rem',
                                                    color: 'var(--text-primary)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.5rem'
                                                }}>
                                                    💰 Bonus/Jarima Tarixi
                                                </div>
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                    {d.salary_adjustments.slice(-5).reverse().map((adj, i) => (
                                                        <div key={i} style={{
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            alignItems: 'center',
                                                            padding: '0.75rem',
                                                            background: adj.type === 'add'
                                                                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(5, 150, 105, 0.1) 100%)'
                                                                : 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.1) 100%)',
                                                            backdropFilter: 'blur(8px)',
                                                            borderRadius: '8px',
                                                            border: adj.type === 'add'
                                                                ? '1px solid rgba(16, 185, 129, 0.3)'
                                                                : '1px solid rgba(239, 68, 68, 0.3)',
                                                            fontSize: '0.8rem',
                                                            transition: 'all 0.2s ease'
                                                        }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                <span style={{ fontSize: '1.2rem' }}>
                                                                    {adj.type === 'add' ? '✅' : '❌'}
                                                                </span>
                                                                <span style={{ color: 'var(--text-primary)', fontWeight: '500' }}>
                                                                    {adj.reason}
                                                                </span>
                                                            </div>
                                                            <span style={{
                                                                fontWeight: '700',
                                                                fontSize: '0.9rem',
                                                                color: adj.type === 'add' ? '#10B981' : '#EF4444'
                                                            }}>
                                                                {adj.type === 'add' ? '+' : '-'}{formatCurrency(adj.amount)}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'settings' && (
                    <div className="fade-in" style={{ maxWidth: '600px', margin: '0 auto' }}>
                        <div className="card" style={{ padding: '1.5rem' }}>
                            <h3 className="font-bold mb-4">Tizim Sozlamalari</h3>
                            <div className="flex-col gap-4">
                                <div>
                                    <label className="text-sm font-bold block mb-1">Kompaniya Nomi</label>
                                    <input
                                        type="text"
                                        className="input"
                                        defaultValue={settings.company_name}
                                        onChange={(e) => StorageService.updateSettings({ company_name: e.target.value })}
                                    />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <div>
                                        <label className="text-sm font-bold block mb-1">Kunlik Maqsad (Yuklar)</label>
                                        <input
                                            type="number"
                                            className="input"
                                            defaultValue={settings.monthly_target_km || 10}
                                            onChange={(e) => StorageService.updateSettings({ monthly_target_km: Number(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-bold block mb-1">Boshqa summalar</label>
                                        <input
                                            type="number"
                                            className="input"
                                            defaultValue={settings.fuel_price_per_liter || 12000}
                                            onChange={(e) => StorageService.updateSettings({ fuel_price_per_liter: Number(e.target.value) })}
                                        />
                                    </div>
                                </div>
                                <button className="btn btn-primary" onClick={() => alert('Saqlandi!')}>
                                    <CheckCircle size={18} className="mr-2" /> Saqlash
                                </button>

                                <form onSubmit={handleChangePin} style={{ marginTop: '2rem', borderTop: '1px solid #eee', paddingTop: '1rem' }}>
                                    <h4 className="font-bold mb-2">Admin PIN kodini almashtirish</h4>
                                    {[
                                        ['current', 'Joriy PIN'],
                                        ['next', 'Yangi PIN (4 ta raqam)'],
                                        ['repeat', 'Yangi PIN (takrorlang)']
                                    ].map(([key, label]) => (
                                        <div key={key} className="mb-4">
                                            <label htmlFor={`pin-${key}`} className="text-sm font-bold block mb-1">{label}</label>
                                            <input
                                                id={`pin-${key}`}
                                                type="password"
                                                inputMode="numeric"
                                                autoComplete="off"
                                                maxLength={4}
                                                required
                                                className="input"
                                                value={pinForm[key]}
                                                onChange={(e) => {
                                                    const value = e.target.value.replace(/\D/g, '');
                                                    setPinForm(f => ({ ...f, [key]: value }));
                                                }}
                                            />
                                        </div>
                                    ))}
                                    <button type="submit" className="btn btn-primary" disabled={pinSaving}>
                                        {pinSaving ? 'Saqlanmoqda...' : 'PIN kodni almashtirish'}
                                    </button>
                                </form>

                                <div style={{ marginTop: '2rem', borderTop: '1px solid #eee', paddingTop: '1rem' }}>
                                    <h4 className="text-red-500 font-bold mb-2">Havf Hududi</h4>
                                    <button className="btn btn-outline" style={{ color: '#EF4444', borderColor: '#EF4444', width: '100%' }} onClick={() => {
                                        if (confirm("Barcha ma'lumotlarni o'chirib tashlamoqchimisiz?")) {
                                            StorageService.clearDB();
                                            window.location.reload();
                                        }
                                    }}>
                                        <Trash2 size={18} className="mr-2" /> Ma'lumotlarni Tozalash
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'legal' && (
                    <div className="fade-in">
                        <div className="card" style={{ padding: '1.5rem' }}>
                            <h3 className="font-bold mb-2">Elektron Shartnoma</h3>
                            <p className="text-xs text-light mb-4">Bu matn haydovchilar profilida ko'rinadi.</p>
                            <textarea
                                className="input"
                                style={{ width: '100%', minHeight: '400px', padding: '1rem', whiteSpace: 'pre-wrap' }}
                                defaultValue={settings.public_contract}
                                id="contract-editor"
                            />
                            <button
                                className="btn btn-primary mt-4"
                                onClick={() => {
                                    const text = document.getElementById('contract-editor').value;
                                    StorageService.updateSettings({ public_contract: text });
                                    alert('Shartnoma yangilandi!');
                                }}
                            >
                                <CheckCircle size={18} className="mr-2" /> Yangilash
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div >
    );
}
