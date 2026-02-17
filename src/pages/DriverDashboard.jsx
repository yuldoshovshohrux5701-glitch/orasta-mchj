import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWork } from '../context/WorkContext';
import { useTheme } from '../context/ThemeContext';
import { Play, Pause, Square, Power, Truck, Coffee, ClipboardList, Clock, User, FileText, LogOut, Wrench, CheckCircle, Map, Sun, Moon, Zap } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import { StorageService } from '../utils/storage';

const formatCurrency = (val) => (val || 0).toLocaleString() + ' UZS';
const formatTime = (secs) => {
    const s = secs || 0;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h}:${m < 10 ? '0' + m : m}:${sec < 10 ? '0' + sec : sec}`;
};

export default function DriverDashboard() {
    const {
        user, logout,
        startSession, startLoading, stopLoading, pauseWork, endDay, resumeDay,
        reportBreakdown, resolveBreakdown
    } = useWork();
    const { themeMode, setThemeMode } = useTheme();

    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('work');
    const [isConfirmingEnd, setIsConfirmingEnd] = useState(false);
    const [tick, setTick] = useState(0);

    // Live update interval
    useEffect(() => {
        const interval = setInterval(() => {
            setTick(t => t + 1);
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    // Fix Leaflet Marker Icon
    useEffect(() => {
        delete L.Icon.Default.prototype._getIconUrl;
        L.Icon.Default.mergeOptions({
            iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
            iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
        });
    }, []);

    const navigateToMap = (app) => {
        if (!user || !user.location) {
            alert('Sizning joylashuvingiz aniqlanmagan.');
            return;
        }
        const lat = user.location?.lat;
        const lng = user.location?.lng;
        // Standard geo URI or app specific links
        const url = app === 'google'
            ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
            : `yandexmaps://maps.yandex.ru/?pt=${lng},${lat}&z=15&l=map`;

        // Fallback for Yandex if not on mobile (web link)
        if (app === 'yandex' && !/Mobi/i.test(navigator.userAgent)) {
            window.open(`https://yandex.com/maps/?pt=${lng},${lat}&z=15&l=map`, '_blank');
        } else {
            window.open(url, '_blank');
        }
    };

    if (!user) return (
        <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <p>Yuklanmoqda...</p>
        </div>
    );

    const { status = 'idle', today_log, monthly_salary = 5000000 } = user;
    const earned = today_log?.total_earned || 0;
    const seconds = today_log?.total_seconds || 0;
    const loads = today_log?.total_loads || 0;

    const getDisplaySeconds = () => {
        // CRITICAL: today_log.total_seconds is ALREADY a live counter updated every 1s by WorkContext.
        // Adding manual elapsed time here causes double-counting and UI discrepancy.
        return today_log?.total_seconds || 0;
    };

    const displaySeconds = getDisplaySeconds();

    // 2. Calculate MONTHLY NET EARNINGS (Cumulative for current month)
    const getMonthlyNetBreakdown = () => {
        if (!today_log) return { monthly_net: 0, today_gross: 0, today_penalties: 0, today_net: 0 };

        const today = new Date();
        const year = today.getFullYear();
        const month = today.getMonth();
        const currentMonthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const dailySalary = monthly_salary / daysInMonth;
        const secondRate = dailySalary / (8 * 60 * 60);

        // A. Sum ALL historical net earnings from this month EXCLUDING today
        let monthHistoricalNet = 0;
        if (user.work_history && Array.isArray(user.work_history)) {
            user.work_history.forEach(entry => {
                if (entry.date.startsWith(currentMonthPrefix) && entry.date !== today_log.date) {
                    monthHistoricalNet += (entry.total_earned || 0);
                }
            });
        }

        // B. Calculate today's live stats
        // History might store today's interim data, so we base our live view on displaySeconds
        const todayGross = displaySeconds * secondRate;
        const latePenalty = (today_log.late_seconds || 0) * secondRate;
        const lunchPenalty = (today_log.extra_lunch_seconds || 0) * secondRate;
        const todayPenalties = latePenalty + lunchPenalty;
        const todayNet = Math.max(0, todayGross - todayPenalties);

        // Final month total
        const totalMonthlyNet = Math.floor(monthHistoricalNet + todayNet);

        return {
            monthly_net: totalMonthlyNet,
            today_gross: Math.floor(todayGross),
            today_penalties: Math.floor(todayPenalties),
            today_net: Math.floor(todayNet)
        };
    };

    const earnings = getMonthlyNetBreakdown();
    const displayEarnings = earnings.monthly_net;

    // Calculate live breakdown stats
    const getLiveBreakdownStats = () => {
        if (!today_log) return { seconds: 0, earnings: 0 };

        const storedSeconds = today_log.total_broken_seconds || 0;
        const storedEarnings = today_log.total_broken_earnings || 0;

        // If currently broken, add live elapsed time and earnings
        if (status === 'broken' && user.current_breakdown_start) {
            const elapsedMs = Date.now() - user.current_breakdown_start;
            const elapsedSeconds = Math.floor(elapsedMs / 1000);

            // CRITICAL: Only calculate compensation if currently within work hours (8:00-18:00)
            const currentHour = new Date().getHours();
            const isWorkHours = currentHour >= 8 && currentHour < 18;

            let liveBreakdownEarnings = 0; // No compensation as per user request

            return {
                seconds: storedSeconds + elapsedSeconds,
                earnings: storedEarnings + liveBreakdownEarnings
            };
        }

        return { seconds: storedSeconds, earnings: storedEarnings };
    };

    const breakdownStats = getLiveBreakdownStats();

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 500000) {
                alert('Rasm hajmi juda katta! 500KB dan kichik rasm tanlang.');
                return;
            }
            const reader = new FileReader();
            reader.onloadend = () => {
                import('../utils/storage').then(m => {
                    m.StorageService.updateUser(user.id, { profile_picture: reader.result });
                    window.location.reload();
                });
            };
            reader.readAsDataURL(file);
        }
    };

    return (
        <div className="mobile-container">

            {/* Glass Header */}
            <div className="glass-header" style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '1.25rem',
                marginBottom: '1rem'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {user.profile_picture ? (
                        <img src={user.profile_picture} style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: '2px solid var(--glass-border)'
                        }} />
                    ) : (
                        <div style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 'bold',
                            fontSize: '1.25rem',
                            boxShadow: '0 4px 12px rgba(99, 102, 241, 0.4)'
                        }}>
                            {user.name.charAt(0)}
                        </div>
                    )}
                    <div>
                        <div style={{ fontWeight: '700', fontSize: '1.1rem', color: 'var(--text-primary)' }}>{user.name}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                            <div className={`status-${status}`}>
                                {status === 'broken' ? 'MASHINA BUZILGAN' : status.toUpperCase()}
                            </div>
                            {StorageService.isNightTime(new Date().getHours()) && status !== 'idle' && status !== 'finished' && (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    background: 'rgba(99, 102, 241, 0.2)',
                                    color: '#818cf8',
                                    padding: '2px 8px',
                                    borderRadius: '12px',
                                    fontSize: '0.7rem',
                                    fontWeight: '700',
                                    border: '1px solid rgba(99, 102, 241, 0.3)'
                                }}>
                                    <Moon size={10} /> TUNGI ISH
                                </div>
                            )}
                        </div>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {/* Theme Toggle Buttons */}
                    <button
                        onClick={() => setThemeMode('auto')}
                        className="btn btn-outline"
                        title="Avto rejim"
                        style={{
                            background: themeMode === 'auto' ? 'var(--accent-primary)' : 'transparent',
                            color: themeMode === 'auto' ? '#fff' : 'var(--text-secondary)',
                            borderColor: themeMode === 'auto' ? 'var(--accent-primary)' : 'var(--glass-border)',
                            padding: '10px',
                            minWidth: 'auto'
                        }}
                    >
                        <Zap size={18} />
                    </button>
                    <button
                        onClick={() => setThemeMode('light')}
                        className="btn btn-outline"
                        title="Yorqin rejim"
                        style={{
                            background: themeMode === 'light' ? 'var(--accent-warning)' : 'transparent',
                            color: themeMode === 'light' ? '#fff' : 'var(--text-secondary)',
                            borderColor: themeMode === 'light' ? 'var(--accent-warning)' : 'var(--glass-border)',
                            padding: '10px',
                            minWidth: 'auto'
                        }}
                    >
                        <Sun size={18} />
                    </button>
                    <button
                        onClick={() => setThemeMode('dark')}
                        className="btn btn-outline"
                        title="Qorong'i rejim"
                        style={{
                            background: themeMode === 'dark' ? 'var(--accent-secondary)' : 'transparent',
                            color: themeMode === 'dark' ? '#fff' : 'var(--text-secondary)',
                            borderColor: themeMode === 'dark' ? 'var(--accent-secondary)' : 'var(--glass-border)',
                            padding: '10px',
                            minWidth: 'auto'
                        }}
                    >
                        <Moon size={18} />
                    </button>

                    <button onClick={() => { logout(); navigate('/login'); }} className="btn btn-outline" style={{
                        background: 'rgba(239, 68, 68, 0.1)',
                        borderColor: 'var(--accent-danger)',
                        color: 'var(--accent-danger)',
                        padding: '10px'
                    }}>
                        <Power size={20} />
                    </button>
                </div>
            </div>

            {/* Main Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0 1.25rem 100px' }}>

                {activeTab === 'work' && (
                    <div className="fade-in flex-col" style={{ gap: '1.25rem' }}>
                        {/* Summary Card - Glass */}
                        <div className="card" style={{
                            padding: '2rem',
                            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.1) 100%)',
                            borderColor: 'rgba(16, 185, 129, 0.4)',
                            boxShadow: '0 8px 32px rgba(16, 185, 129, 0.3)'
                        }}>
                            <div className="flex-between">
                                <div>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        {StorageService.isNightTime(new Date().getHours()) && status !== 'idle' && (
                                            <span style={{ color: '#818cf8', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 'bold' }}>
                                                <Moon size={14} /> Tungi ish rejimi
                                            </span>
                                        )}
                                        {!StorageService.isNightTime(new Date().getHours()) && "Oylik Sof Daromad (Jonli)"}
                                        {StorageService.isNightTime(new Date().getHours()) && status === 'idle' && "Oylik Sof Daromad (Jonli)"}
                                    </div>
                                    <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--accent-success)' }}>
                                        {formatCurrency(displayEarnings)}
                                    </div>
                                    {/* Detailed breakdown for today's contribution */}
                                    <div style={{ fontSize: '1.25rem', color: 'var(--text-muted)', marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span>Bugun ishlangan (sof):</span>
                                            <span style={{ color: earnings.today_net > 0 ? 'var(--accent-success)' : 'var(--text-primary)', fontWeight: '700' }}>
                                                {formatCurrency(earnings.today_net)}
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem', opacity: 0.8 }}>
                                            <span>Yalpi jami (daromad):</span>
                                            <span>{formatCurrency(earnings.today_gross)}</span>
                                        </div>
                                    </div>
                                    {earnings.today_penalties > 0 && (
                                        <div style={{ color: 'var(--accent-danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            {StorageService.isNightTime(new Date().getHours()) && <Sun size={10} />}
                                            {StorageService.isNightTime(new Date().getHours()) ? 'Kunduzgi smenadan jarima: ' : 'Bugungi jarima: '}
                                            -{formatCurrency(earnings.today_penalties)}
                                        </div>
                                    )}
                                </div>
                                {/* Penalties delay labels */}
                                {(today_log?.late_seconds > 0 || today_log?.extra_lunch_seconds > 0) && (
                                    <div style={{ fontSize: '0.75rem', color: 'var(--accent-danger)', marginTop: '0.8rem', padding: '4px 8px', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '4px' }}>
                                        {today_log?.late_seconds > 0 && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <Clock size={12} /> Kechikish: {Math.floor(today_log.late_seconds / 60)} min
                                            </div>
                                        )}
                                        {today_log?.extra_lunch_seconds > 0 && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                                                <Coffee size={12} /> Tushlik ortiq: {Math.floor(today_log.extra_lunch_seconds / 60)} min
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Vaqt</div>
                                <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>{formatTime(displaySeconds)}</div>
                            </div>
                        </div>
                        <div style={{
                            marginTop: '1.5rem',
                            paddingTop: '1rem',
                            borderTop: '1px solid rgba(16, 185, 129, 0.3)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '1rem',
                            color: 'var(--text-secondary)'
                        }}>
                            <span>Yuklar soni:</span>
                            <span style={{ fontWeight: '700', color: 'var(--accent-success)' }}>{loads} ta</span>
                        </div>

                        {/* Breakdown Stats - Show if any breakdown happened today */}
                        {user.today_log?.total_broken_seconds > 0 && (
                            <div className="card" style={{
                                padding: '1.5rem',
                                background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(185, 28, 28, 0.1) 100%)',
                                borderColor: 'rgba(239, 68, 68, 0.4)',
                                boxShadow: '0 8px 32px rgba(239, 68, 68, 0.2)'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '0.5rem' }}>
                                    <Wrench size={24} className="text-red-500" />
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                        <div style={{ fontSize: '0.875rem', color: '#94A3B8' }}>Buzilgan vaqt:</div>
                                        <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                                            {formatTime(breakdownStats.seconds)}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Night Work Card - Glass */}
                        {user.today_log?.night_work_seconds > 0 && (
                            <div className="card" style={{
                                padding: '1.5rem',
                                background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.4) 0%, rgba(15, 23, 42, 0.2) 100%)',
                                borderColor: 'rgba(51, 65, 85, 0.5)',
                                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
                                    <span style={{ fontSize: '2rem' }}>🌙</span>
                                    <div>
                                        <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Tungi ish:</div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                                            {StorageService.formatDetailedTime(user.today_log.night_work_seconds)}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Confirmation Screen */}
                        {isConfirmingEnd ? (
                            <div className="card text-center fade-in" style={{
                                padding: '2rem',
                                border: '2px solid var(--accent-danger)',
                                background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(239, 68, 68, 0.05) 100%)'
                            }}>
                                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⚠️</div>
                                <h3 className="text-xl font-bold mb-2">Ishni yakunlash</h3>
                                <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                                    Bugungi ish kunini butkul yakunlashni tasdiqlaysizmi?
                                </p>

                                <div style={{
                                    padding: '1.5rem',
                                    background: 'rgba(0,0,0,0.2)',
                                    borderRadius: '12px',
                                    marginBottom: '1.5rem'
                                }}>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Bugungi daromad (taxminiy):</div>
                                    <div style={{ fontSize: '1.75rem', fontWeight: '800', color: 'var(--accent-success)' }}>
                                        {formatCurrency(earnings.today_net)}
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                                        * Jarimalar va kechikishlar hisoblangan
                                    </div>
                                </div>

                                <div className="flex-col gap-3">
                                    <button
                                        onClick={() => {
                                            endDay();
                                            setIsConfirmingEnd(false);
                                        }}
                                        className="btn btn-primary"
                                        style={{
                                            width: '100%',
                                            padding: '1.1rem',
                                            background: '#EF4444',
                                            border: 'none',
                                            fontWeight: '700',
                                            boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)'
                                        }}
                                    >
                                        ✅ TASDIQLASH (YAKUNLASH)
                                    </button>
                                    <button
                                        onClick={() => setIsConfirmingEnd(false)}
                                        className="btn btn-outline"
                                        style={{ width: '100%', padding: '1rem', fontWeight: '600' }}
                                    >
                                        ❌ Bekor qilish
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                {status === 'idle' && (
                                    (() => {
                                        const now = new Date();
                                        const hour = now.getHours();
                                        // FIXED: Allow starting after 18:00 if overtime is allowed
                                        const canStart = (hour >= 4 && hour < 18) || (hour >= 18 && user.overtime_allowed);
                                        const isTooLate = hour >= 18 && !user.overtime_allowed;
                                        const isNightWork = hour >= 18 || hour < 8;

                                        return (
                                            <div className="card text-center" style={{ padding: '2rem' }}>
                                                <div style={{ fontSize: '3.5rem', marginBottom: '1.5rem' }}>🚚</div>
                                                <h3 className="text-xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Xush kelibsiz!</h3>
                                                <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                                                    {isNightWork && user.overtime_allowed
                                                        ? '🌙 Tungi ishni boshlash uchun pastdagi tugmani bosing.'
                                                        : 'Bugungi ishni boshlash uchun pastdagi tugmani bosing.'}
                                                </p>

                                                {isTooLate && (
                                                    <div style={{
                                                        background: '#FEE2E2',
                                                        color: '#991B1B',
                                                        padding: '1rem',
                                                        borderRadius: '8px',
                                                        marginBottom: '1rem',
                                                        fontSize: '0.9rem'
                                                    }}>
                                                        ⏰ Ish vaqti tugadi (18:00). Tungi ish uchun admin ruxsati kerak.
                                                    </div>
                                                )}

                                                <button
                                                    onClick={startSession}
                                                    disabled={!canStart}
                                                    className="btn btn-primary"
                                                    style={{
                                                        width: '100%',
                                                        padding: '1.25rem',
                                                        fontSize: '1.2rem',
                                                        opacity: canStart ? 1 : 0.5,
                                                        cursor: canStart ? 'pointer' : 'not-allowed'
                                                    }}
                                                >
                                                    <Play className="mr-2" /> Boshladim
                                                </button>
                                            </div>
                                        );
                                    })()
                                )}

                                {(status === 'working' || status === 'loading') && (
                                    <div className="flex-col gap-4">
                                        <div className="card flex-center flex-col" style={{ padding: '1.5rem', border: '2px solid var(--primary)' }}>
                                            {status === 'loading' ? (
                                                <div className="text-blue-500 font-bold flex flex-col items-center gap-2">
                                                    <Truck size={48} className="animate-bounce" />
                                                    <span>YUK ORTYAPMAN...</span>
                                                </div>
                                            ) : (
                                                <div className="text-green-500 font-bold flex flex-col items-center gap-2">
                                                    <Play size={48} />
                                                    <span>ISH DAVOM ETMOQDA</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex-col gap-3">
                                            {status === 'working' ? (
                                                <button onClick={startLoading} className="btn" style={{ padding: '1.25rem', background: '#3B82F6', color: 'white', fontSize: '1.1rem' }}>
                                                    <Truck className="mr-2" /> Yuk ortyapman
                                                </button>
                                            ) : (
                                                <button onClick={stopLoading} className="btn" style={{ padding: '1.25rem', background: '#10B981', color: 'white', fontSize: '1.1rem' }}>
                                                    <ClipboardList className="mr-2" /> Yuk ortish tugadi
                                                </button>
                                            )}
                                            <button onClick={pauseWork} className="btn" style={{ padding: '1.25rem', background: '#F59E0B', color: 'white', fontSize: '1.1rem' }}>
                                                <Coffee className="mr-2" /> Abet (Tanaffus)
                                            </button>

                                            {/* MASHINA BUZILDI BUTTON */}
                                            {status === 'working' && (
                                                <button
                                                    onClick={() => { if (confirm('Mashina buzilganini tasdiqlaysizmi? Sizga 20% maosh yoziladi.')) reportBreakdown(); }}
                                                    className="btn"
                                                    style={{ padding: '1.25rem', background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', color: 'white', fontSize: '1.1rem' }}
                                                >
                                                    <Wrench className="mr-2" /> Mashina Buzildi !
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {status === 'broken' && (
                                    <div className="card text-center" style={{
                                        padding: '2rem',
                                        background: 'rgba(239, 68, 68, 0.1)',
                                        borderColor: '#EF4444',
                                        boxShadow: '0 0 20px rgba(239, 68, 68, 0.2)'
                                    }}>
                                        <Wrench size={48} className="text-danger mb-3 animate-pulse" />
                                        <h3 className="mb-2 font-bold text-danger" style={{ fontSize: '1.5rem' }}>MASHINA BUZILGAN</h3>
                                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                                            Mashina tuzatilmaguncha daromad hisoblanmaydi.
                                        </p>
                                        <div style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1.5rem', color: 'var(--text-primary)' }}>
                                            {formatTime(breakdownStats.seconds)}
                                        </div>
                                        <button
                                            onClick={resolveBreakdown}
                                            className="btn btn-primary"
                                            style={{ width: '100%', padding: '1.25rem', background: '#10B981', border: 'none' }}
                                        >
                                            <CheckCircle className="mr-2" /> Mashina Tuzatildi
                                        </button>
                                    </div>
                                )}

                                {status === 'paused' && (
                                    <div className="card text-center" style={{ padding: '2rem' }}>
                                        <Coffee size={48} className="text-warning mb-3" />
                                        <h3 className="mb-4 font-bold">Tanaffusdasiz</h3>
                                        <button onClick={startSession} className="btn btn-primary" style={{ width: '100%', padding: '1.25rem' }}>
                                            <Play className="mr-2" /> Ishni Davom Ettirish
                                        </button>
                                    </div>
                                )}

                                {status === 'finished' && (
                                    <div className="card text-center" style={{ padding: '2rem' }}>
                                        <div style={{ fontSize: '3rem' }}>✅</div>
                                        <h3 className="text-xl font-bold mb-2">Bugun Ish Tugadi</h3>
                                        <div style={{ fontSize: '2rem', fontWeight: 'bold' }} className="text-primary">{formatCurrency(earned)}</div>
                                        <p className="text-light text-sm mb-6">Jami daromad</p>

                                        <div className="flex-col gap-3">
                                            <button onClick={resumeDay} className="btn btn-primary" style={{ width: '100%', padding: '1rem' }}>
                                                <Play className="mr-2" /> Davom ettirish (Xato bosdim)
                                            </button>
                                            <button onClick={() => { logout(); navigate('/login'); }} className="btn btn-outline" style={{ width: '100%', padding: '1rem' }}>
                                                <LogOut className="mr-2" /> Tizimdan chiqish
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Common End Day Button for all active states */}
                                {['working', 'loading', 'broken', 'paused'].includes(status) && (
                                    <button
                                        onClick={() => setIsConfirmingEnd(true)}
                                        className="btn btn-outline"
                                        style={{ padding: '1rem', marginTop: '1rem', color: '#EF4444', borderColor: '#EF4444' }}
                                    >
                                        <Square size={20} className="mr-2" /> Ish Kunini Yakunlash
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                )}

                {activeTab === 'map' && (
                    <div className="fade-in" style={{ height: 'calc(100vh - 200px)', display: 'flex', flexDirection: 'column' }}>
                        <div className="card" style={{ flex: 1, padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', position: 'relative' }}>
                            <div style={{ padding: '0.5rem', background: '#fff', borderBottom: '1px solid #eee', fontSize: '0.8rem', color: '#666', textAlign: 'center' }}>
                                Sizning joylashuvingiz: {user.location ? `${user.location.lat.toFixed(4)}, ${user.location.lng.toFixed(4)}` : 'Aniqlanmoqda...'}
                            </div>
                            {user.location ? (
                                <MapContainer
                                    center={[user.location.lat, user.location.lng]}
                                    zoom={15}
                                    style={{ flex: 1, width: '100%', zIndex: 0 }}
                                >
                                    <TileLayer
                                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                        attribution='&copy; OSM'
                                    />
                                    <Marker position={[user.location.lat, user.location.lng]}>
                                        <Popup>Siz shu yerdasiz</Popup>
                                    </Marker>
                                </MapContainer>
                            ) : (
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#f5f5f5', padding: '20px', textAlign: 'center' }}>
                                    <div className="animate-pulse" style={{ marginBottom: '1rem', fontSize: '3rem' }}>📍</div>
                                    <p style={{ color: '#333', fontWeight: 'bold', marginBottom: '10px' }}>Joylashuv olinmoqda...</p>
                                    <p style={{ color: '#666', fontSize: '0.9rem', marginBottom: '20px' }}>
                                        Agar uzoq vaqt ko'rinmasa, GPS yoqilganligini tekshiring yoki "Ishni boshlash" tugmasini bosing.
                                    </p>
                                    <button
                                        onClick={() => {
                                            navigator.geolocation.getCurrentPosition(
                                                (pos) => {
                                                    const { latitude, longitude } = pos.coords;
                                                    // Manually update local user object to show map immediately
                                                    // In a real app, this should update context, but for visual feedback:
                                                    if (user) {
                                                        const updatedUser = { ...user, location: { lat: latitude, lng: longitude, timestamp: Date.now() } };
                                                        // We can't easily update context user from here without a setter exposed in context 
                                                        // that merges deeply, usually syncUser does it.
                                                        // For now, let's force a reload on success or trust the browser prompt.
                                                        alert("Joylashuv aniqlandi! Iltimos, sahifani yangilang.");
                                                        window.location.reload();
                                                    }
                                                },
                                                (err) => alert("Xatolik: " + err.message)
                                            );
                                        }}
                                        className="btn btn-outline"
                                        style={{ fontSize: '0.9rem', padding: '10px 20px' }}
                                    >
                                        Qayta urinish
                                    </button>
                                </div>
                            )}

                            <div style={{
                                position: 'absolute',
                                bottom: '20px',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                display: 'flex',
                                gap: '10px',
                                width: '90%',
                                zIndex: 1000
                            }}>
                                <button className="btn" style={{ flex: 1, background: '#4285F4', color: 'white', fontSize: '0.8rem' }} onClick={() => navigateToMap('google')}>
                                    Google Maps
                                </button>
                                <button className="btn" style={{ flex: 1, background: '#FC3F1D', color: 'white', fontSize: '0.8rem' }} onClick={() => navigateToMap('yandex')}>
                                    Yandex Maps
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'history' && (
                    <div className="fade-in flex-col gap-4">
                        <h2 className="text-lg font-bold">Ish Tarixi</h2>
                        {user.work_history && user.work_history.length > 0 ? (
                            user.work_history.slice(-7).reverse().map((h, i) => {
                                // CRITICAL: For today's entry in history, show the same NET as dashboard
                                const isToday = h.date === today_log.date;
                                const displayEarned = isToday ? earnings.today_net : h.total_earned;

                                return (
                                    <div key={i} className="card" style={{
                                        padding: '1.25rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.75rem',
                                        background: 'var(--card-bg)'
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <div className="font-bold" style={{ fontSize: '1.1rem' }}>{h.date} {isToday && <span style={{ fontSize: '0.7rem', color: 'var(--accent-success)', marginLeft: '4px' }}>(Bugun)</span>}</div>
                                            <div className="text-primary font-bold" style={{ fontSize: '1.1rem' }}>
                                                {formatCurrency(displayEarned)}
                                            </div>
                                        </div>

                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: '1fr 1fr',
                                            gap: '0.75rem',
                                            fontSize: '0.85rem'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
                                                <Sun size={14} className="text-warning" />
                                                <span>{formatTime(h.total_work_seconds || (h.total_seconds || 0))} ish</span>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
                                                <Moon size={14} className="text-indigo-400" />
                                                <span>{StorageService.formatDetailedTime(h.night_work_seconds || 0)} tungi</span>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
                                                <Wrench size={14} className="text-red-400" />
                                                <span>{formatTime(h.total_broken_seconds || 0)} buzilgan</span>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
                                                <Zap size={14} className="text-success" />
                                                <span>{h.total_loads || 0} yuk</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        ) : <p className="text-center text-light p-4">Hali tarix yo'q</p>}
                    </div>
                )}

                {activeTab === 'profile' && (
                    <div className="fade-in flex-col gap-4">
                        <div className="card text-center" style={{ padding: '2rem' }}>
                            <div style={{ position: 'relative', width: '100px', height: '100px', margin: '0 auto 1rem' }}>
                                {user.profile_picture ? (
                                    <img src={user.profile_picture} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--primary)' }} />
                                ) : (
                                    <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem' }}>👤</div>
                                )}
                                <label style={{ position: 'absolute', bottom: 0, right: 0, background: 'var(--primary)', color: 'white', width: '30px', height: '30px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                                    <ClipboardList size={16} />
                                    <input type="file" onChange={handleImageUpload} style={{ display: 'none' }} />
                                </label>
                            </div>
                            <h2 className="font-bold text-xl">{user.name}</h2>
                            <p className="text-light">{user.phone}</p>
                        </div>
                        <div className="card" style={{ padding: '1.25rem' }}>
                            <h3 className="font-bold mb-3">Sozlamalar</h3>
                            <button className="btn btn-outline" style={{ width: '100%' }} onClick={() => {
                                import('../utils/storage').then(m => alert(m.StorageService.getSettings().public_contract));
                            }}>
                                <FileText className="mr-2" size={18} /> Shartnomani ko'rish
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom Nav - Glass */}
            <div style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                background: 'var(--glass-bg)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                borderTop: '1px solid var(--glass-border)',
                display: 'flex',
                padding: '12px 0',
                boxShadow: '0 -4px 16px rgba(0, 0, 0, 0.3)'
            }}>
                <button
                    onClick={() => setActiveTab('work')}
                    style={{
                        flex: 1,
                        background: 'none',
                        border: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        color: activeTab === 'work' ? 'var(--accent-success)' : 'var(--text-muted)',
                        transition: 'all 0.3s ease',
                        cursor: 'pointer'
                    }}
                >
                    <Play size={22} />
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'work' ? '600' : '400' }}>Ish</span>
                </button>
                <button
                    onClick={() => setActiveTab('map')}
                    style={{
                        flex: 1,
                        background: 'none',
                        border: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        color: activeTab === 'map' ? '#6366f1' : 'var(--text-muted)',
                        transition: 'all 0.3s ease',
                        cursor: 'pointer'
                    }}
                >
                    <Map size={22} />
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'map' ? '600' : '400' }}>Xarita</span>
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    style={{
                        flex: 1,
                        background: 'none',
                        border: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        color: activeTab === 'history' ? 'var(--accent-primary)' : 'var(--text-muted)',
                        transition: 'all 0.3s ease',
                        cursor: 'pointer'
                    }}
                >
                    <Clock size={22} />
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'history' ? '600' : '400' }}>Tarix</span>
                </button>
                <button
                    onClick={() => setActiveTab('profile')}
                    style={{
                        flex: 1,
                        background: 'none',
                        border: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        color: activeTab === 'profile' ? 'var(--accent-secondary)' : 'var(--text-muted)',
                        transition: 'all 0.3s ease',
                        cursor: 'pointer'
                    }}
                >
                    <User size={22} />
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'profile' ? '600' : '400' }}>Profil</span>
                </button>
            </div>
        </div >
    );
}
