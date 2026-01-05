import { useState, useEffect } from 'react';
import { useWork } from '../context/WorkContext';
import { StorageService } from '../utils/storage';
import { MapPin, DollarSign, Clock, Search, Settings, Users, Calendar, Fuel, FileText, RefreshCw, LogOut, Trash2, TrendingUp, TrendingDown, Activity, Wrench, AlertTriangle, CheckCircle, Cloud, CloudUpload } from 'lucide-react';
import LiveMap from '../components/Map/LiveMap';

export default function AdminDashboard() {
    const { user, db, settings, logout } = useWork();
    const [activeTab, setActiveTab] = useState('list'); // list | map | reports | settings
    const [monitorId, setMonitorId] = useState(null);
    const [mapCenter, setMapCenter] = useState(null);
    const [editingUser, setEditingUser] = useState(null);

    // Navigate hook removed because it was causing issues and wasn't used here
    // Actually, navigate hook cannot be used conditionally or inside strict mode like this if not imported top level.
    // Let's use simple window.location.reload() or render a Redirect component if available.
    // Better: return a strict Redirect logic.

    if (!user || user.role !== 'admin') {
        // Force redirect to login
        setTimeout(() => window.location.href = '/', 100);
        return <div className="p-4 text-center">Chiqilmoqda...</div>;
    }

    // Calculate totals
    const totalDrivers = db.users.filter(u => u.role === 'driver').length;
    const activeNow = db.users.filter(u => u.role === 'driver' && ['working', 'loading'].includes(u.status)).length;

    const getStatusColor = (status) => {
        switch (status) {
            case 'working': return '#10B981'; // Green
            case 'loading': return '#3B82F6'; // Blue
            case 'paused': return '#F59E0B'; // Orange
            case 'paused_idle': return '#EF4444'; // Red (Auto-pause)
            case 'arrived': return '#6366F1'; // Indigo
            default: return '#9CA3AF'; // Gray
        }
    };

    // Auto-center map on first active driver
    useEffect(() => {
        if (!mapCenter) {
            const active = db.users.find(u => u.role === 'driver' && u.location);
            if (active) setMapCenter(active.location);
        }
    }, [db.users, mapCenter]);

    const mapMarkers = db.users
        .filter(u => u.role === 'driver' && u.location)
        .map(u => ({
            position: u.location,
            name: u.name,
            role: 'Haydovchi',
            status: u.status,
            speed: (u.today_route && u.today_route.length > 0) ? u.today_route[u.today_route.length - 1].s : 0,
            sessionTime: (u.today_log?.total_seconds / 3600).toFixed(1) + 'h',
            lastSeen: new Date().toLocaleTimeString() // Mock live
        }));

    return (
        <div className="admin-container fade-in" style={{ paddingBottom: '80px', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>

            {/* Admin Header */}
            <div className="glass-header flex-between" style={{ padding: '1rem' }}>
                <div>
                    <h1 className="text-primary font-bold text-lg">Fleet Management</h1>
                    <span className="text-xs text-light">Orasta Avto MCHJ</span>
                </div>
                <div className="flex gap-2" style={{ gap: '0.5rem' }}>
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: StorageService.isCloudConnected() ? '#ECFDF5' : '#F3F4F6',
                            color: StorageService.isCloudConnected() ? '#059669' : '#6B7280',
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '0.65rem',
                            fontWeight: 'bold',
                            textTransform: 'uppercase'
                        }}
                    >
                        <Cloud size={14} /> {StorageService.isCloudConnected() ? 'Online' : 'Offline'}
                    </div>

                    <button
                        onClick={() => StorageService.forceSyncToCloud()}
                        className="text-xs btn-outline"
                        style={{ color: '#3B82F6', border: '1px solid #3B82F6', display: 'flex', alignItems: 'center', gap: '4px' }}
                        title="Ma'lumotlarni bulutga yuklash"
                    >
                        <CloudUpload size={14} /> Bulutga
                    </button>

                    <button
                        onClick={() => StorageService.clearDB()}
                        className="text-xs btn-outline"
                        style={{ background: '#DC2626', color: 'white', border: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}
                        title="Bazani tozalash"
                    >
                        <Trash2 size={14} /> Tozalash
                    </button>
                    <button
                        onClick={() => window.location.reload()}
                        className="text-xs btn-primary"
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                        title="Yangilash"
                    >
                        <RefreshCw size={14} /> Yangilash
                    </button>
                    <button
                        onClick={logout}
                        className="text-xs btn-outline"
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                        <LogOut size={14} /> Chiqish
                    </button>
                </div>
            </div>

            {/* Stats Bar */}
            <div className="admin-stats-grid">
                <div className="card" style={{ padding: '1rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Users size={24} color="white" />
                    </div>
                    <div>
                        <div className="text-2xl font-bold">{activeNow} / {totalDrivers}</div>
                        <div className="text-xs text-light">Faol Haydovchilar</div>
                    </div>
                </div>
                <div className="card" style={{ padding: '1rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Calendar size={24} color="white" />
                    </div>
                    <div>
                        <div className="text-2xl font-bold">{new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()}</div>
                        <div className="text-xs text-light">Ish Kunlari</div>
                    </div>
                </div>
                <div
                    className="card"
                    style={{ padding: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '1rem' }}
                    onClick={() => {
                        const newPrice = prompt("Yonilg'i narxi (UZS/litr):", settings.fuel_price_per_liter || 12000);
                        if (newPrice && !isNaN(newPrice)) {
                            import('../utils/storage').then(m => {
                                m.StorageService.updateSettings({ fuel_price_per_liter: Number(newPrice) });
                                window.location.reload();
                            });
                        }
                    }}
                    title="O'zgartirish uchun bosing"
                >
                    <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Fuel size={24} color="white" />
                    </div>
                    <div>
                        <div className="text-2xl font-bold">{(settings.fuel_price_per_liter || 12000).toLocaleString()}</div>
                        <div className="text-xs text-light">Yonilg'i (UZS/L)</div>
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="admin-nav-tabs">
                <button
                    className={`btn ${activeTab === 'list' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('list')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <Users size={16} /> Ro'yxat
                </button>
                <button
                    className={`btn ${activeTab === 'map' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('map')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <MapPin size={16} /> Xarita
                </button>
                <button
                    className={`btn ${activeTab === 'expenses' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('expenses')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <DollarSign size={16} /> Moliya
                </button>
                <button
                    className={`btn ${activeTab === 'history' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('history')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <Clock size={16} /> Tarix
                </button>
                <button
                    className={`btn ${activeTab === 'reports' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('reports')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <Activity size={16} /> Hisobotlar
                </button>
                <button
                    className={`btn ${activeTab === 'settings' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('settings')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <Settings size={16} /> Sozlamalar
                </button>
                <button
                    className={`btn ${activeTab === 'legal' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setActiveTab('legal')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                    <FileText size={16} /> Shartnoma
                </button>
            </div>

            {/* Main Content */}
            <div className="admin-main-grid">

                {/* Left: Driver List & Alerts */}
                <div className={`admin-sidebar shadow-sm ${activeTab !== 'list' ? 'mobile-hide' : ''}`}>

                    {/* ALERTS SECTION (New) */}
                    <div style={{ padding: '1rem', background: '#FFF1F2', borderBottom: '1px solid #FECDD3' }}>
                        <h3 className="font-bold text-red-600 flex items-center gap-2" style={{ fontSize: '0.9rem' }}>
                            ⚠ OGOHLANTIRISHLAR (ALERTS)
                        </h3>
                        <div className="flex-col" style={{ gap: '0.5rem', marginTop: '0.5rem' }}>
                            {/* Fake Alerts Calculation */}
                            {db.users.filter(u => u.role === 'driver').map(u => {
                                const alerts = [];
                                // 1. Idle > 10m
                                if (u.status === 'paused_idle') alerts.push(`${u.name}: 10+ daqiqa harakatsiz!`);
                                // 2. Overtime > 8h
                                if ((u.today_log?.total_seconds || 0) > 8 * 3600) alerts.push(`${u.name}: 8 soatdan oshdi!`);
                                // 3. No signal (mock logic: if lastActive > 20 mins ago) - Not implemented fully yet

                                return alerts.map((a, i) => (
                                    <div key={u.id + i} style={{ fontSize: '0.75rem', padding: '4px 8px', background: 'white', borderRadius: '4px', border: '1px solid #FECDD3', color: '#BE123C' }}>
                                        {a}
                                    </div>
                                ));
                            })}
                            <div style={{ fontSize: '0.7rem', color: '#888', fontStyle: 'italic' }}>Boshqa jiddiy xatoliklar yo'q.</div>
                        </div>
                    </div>

                    {/* Driver List */}
                    <div className="flex-col" style={{ gap: '1rem', padding: '1rem' }}>
                        {db.users.filter(u => u.role === 'driver').map(driver => (
                            <div key={driver.id} className="card" style={{ padding: '1rem', borderLeft: `4px solid ${getStatusColor(driver.status)}` }}>
                                <div className="flex-between">
                                    <div>
                                        <div className="font-bold">{driver.name}</div>
                                        <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>{driver.status.toUpperCase()}</div>
                                    </div>

                                    {/* Salary Edit Control */}
                                    {editingUser === driver.id ? (
                                        <div className="flex items-center gap-2 fade-in" onClick={e => e.stopPropagation()}>
                                            <div style={{ position: 'relative' }}>
                                                <input
                                                    type="number"
                                                    defaultValue={driver.salary_base || 3000000}
                                                    id={`salary-${driver.id}`}
                                                    className="input"
                                                    style={{ width: '120px', padding: '4px', fontSize: '0.8rem' }}
                                                    onChange={(e) => {
                                                        const val = Number(e.target.value);
                                                        const el = document.getElementById(`salary-preview-${driver.id}`);
                                                        if (el) el.innerText = val.toLocaleString() + ' UZS';
                                                    }}
                                                />
                                                <div
                                                    id={`salary-preview-${driver.id}`}
                                                    style={{
                                                        position: 'absolute',
                                                        top: '-20px',
                                                        left: '0',
                                                        fontSize: '0.7rem',
                                                        background: '#333',
                                                        color: '#fff',
                                                        padding: '2px 4px',
                                                        borderRadius: '4px',
                                                        whiteSpace: 'nowrap',
                                                        zIndex: 10
                                                    }}
                                                >
                                                    {(driver.salary_base || 3000000).toLocaleString()} UZS
                                                </div>
                                            </div>
                                            <button
                                                className="btn btn-primary"
                                                style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                                                onClick={() => {
                                                    const val = Number(document.getElementById(`salary-${driver.id}`).value);
                                                    import('../utils/storage').then(m => {
                                                        m.StorageService.updateUser(driver.id, { salary_base: val });
                                                        setEditingUser(null);
                                                    });
                                                }}
                                            >
                                                OK
                                            </button>
                                        </div>
                                    ) : (
                                        <button onClick={() => setEditingUser(driver.id)} className="text-light hover:text-primary">
                                            <Settings size={16} />
                                        </button>
                                    )}
                                </div>

                                <div className="text-sm mt-2">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                                        <MapPin size={12} /> Joylashuv: {driver.location ? <span style={{ color: '#10B981' }}>Onlayn</span> : <span style={{ color: '#9CA3AF' }}>Noma'lum</span>}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                                        <DollarSign size={12} /> Ishladi: <b>{(driver.today_log?.total_earned || 0).toLocaleString()} UZS</b>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                                        <span className="text-xs text-light">Oylik (baza): {(driver.salary_base || 0).toLocaleString()} UZS</span>
                                    </div>

                                    {/* Total Adjustments Display */}
                                    {(() => {
                                        const total = (driver.salary_adjustments || []).reduce((sum, a) =>
                                            a.type === 'add' ? sum + a.amount : sum - a.amount, 0);
                                        if (total !== 0) {
                                            return (
                                                <div style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    padding: '4px 8px',
                                                    background: total > 0 ? '#D1FAE5' : '#FEE2E2',
                                                    borderRadius: '4px',
                                                    marginTop: '4px'
                                                }}>
                                                    {total > 0 ? <TrendingUp size={12} color="#10B981" /> : <TrendingDown size={12} color="#EF4444" />}
                                                    <span style={{ fontSize: '0.75rem', color: total > 0 ? '#059669' : '#DC2626' }}>
                                                        {total > 0 ? '+' : ''}{total.toLocaleString()} UZS (o'zgarish)
                                                    </span>
                                                </div>
                                            );
                                        }
                                        return null;
                                    })()}
                                </div>

                                {/* Salary Calculator Section */}
                                <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#F9FAFB', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
                                    <div style={{ position: 'relative', marginBottom: '0.5rem' }}>
                                        {/* Formatted Preview */}
                                        <div
                                            id={`adj-preview-${driver.id}`}
                                            style={{
                                                position: 'absolute',
                                                top: '-28px',
                                                left: '0',
                                                right: '0',
                                                fontSize: '0.75rem',
                                                background: '#1F2937',
                                                color: '#fff',
                                                padding: '4px 8px',
                                                borderRadius: '4px',
                                                textAlign: 'center',
                                                fontWeight: 'bold',
                                                transition: 'all 0.3s'
                                            }}
                                        >
                                            Summani kiriting
                                        </div>
                                        <input
                                            type="number"
                                            id={`adj-amount-${driver.id}`}
                                            placeholder="Summa"
                                            className="input"
                                            style={{ width: '100%', padding: '8px', fontSize: '0.9rem', textAlign: 'center' }}
                                            defaultValue={0}
                                            onChange={(e) => {
                                                const val = Number(e.target.value) || 0;
                                                const preview = document.getElementById(`adj-preview-${driver.id}`);
                                                if (preview) {
                                                    if (val === 0) {
                                                        preview.textContent = "Summani kiriting";
                                                        preview.style.background = "#1F2937";
                                                    } else {
                                                        let verbose = "";
                                                        if (val >= 1000000) verbose = ` (${(val / 1000000).toFixed(1)} mln)`;
                                                        else if (val >= 1000) verbose = ` (${(val / 1000).toFixed(0)} ming)`;

                                                        preview.textContent = val.toLocaleString() + ' UZS' + verbose;
                                                        preview.style.background = val > 500000 ? "#DC2626" : "#1F2937"; // Red highlight for large amounts
                                                    }
                                                }
                                            }}
                                        />
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                        <input
                                            type="text"
                                            id={`adj-reason-${driver.id}`}
                                            placeholder="Sabab (Bonus/Jarima)"
                                            className="input"
                                            style={{ flex: 1, padding: '6px', fontSize: '0.8rem' }}
                                        />
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <button
                                            className="btn"
                                            style={{ flex: 1, background: '#10B981', color: 'white', fontSize: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                                            onClick={() => {
                                                const amount = document.getElementById(`adj-amount-${driver.id}`).value;
                                                const reason = document.getElementById(`adj-reason-${driver.id}`).value || 'Bonus';

                                                if (amount && Number(amount) > 0) {
                                                    const formatted = Number(amount).toLocaleString();
                                                    if (confirm(`DIQQAT: ${driver.name}ga ${formatted} UZS QO'SHMOQCHIMISIZ?`)) {
                                                        import('../utils/storage').then(m => {
                                                            m.StorageService.addSalaryAdjustment(driver.id, 'add', amount, reason);
                                                            window.location.reload();
                                                        });
                                                    }
                                                }
                                            }}
                                        >
                                            <TrendingUp size={14} /> Qo'shish
                                        </button>
                                        <button
                                            className="btn"
                                            style={{ flex: 1, background: '#EF4444', color: 'white', fontSize: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                                            onClick={() => {
                                                const amount = document.getElementById(`adj-amount-${driver.id}`).value;
                                                const reason = document.getElementById(`adj-reason-${driver.id}`).value || 'Chegirma';

                                                if (amount && Number(amount) > 0) {
                                                    const formatted = Number(amount).toLocaleString();
                                                    if (confirm(`DIQQAT: ${driver.name}dan ${formatted} UZS AYIRMOQCHIMISIZ?`)) {
                                                        import('../utils/storage').then(m => {
                                                            m.StorageService.addSalaryAdjustment(driver.id, 'subtract', amount, reason);
                                                            window.location.reload();
                                                        });
                                                    }
                                                }
                                            }}
                                        >
                                            <TrendingDown size={14} /> Ayirish
                                        </button>
                                    </div>

                                    {/* History Button */}
                                    <button
                                        className="btn btn-outline"
                                        style={{ width: '100%', marginTop: '0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                                        onClick={() => {
                                            const adjustments = driver.salary_adjustments || [];
                                            const history = driver.work_history || [];

                                            let msg = `📊 ${driver.name} - Tarix\n\n`;

                                            msg += `💰 OYLIK O'ZGARISHLAR:\n`;
                                            if (adjustments.length === 0) {
                                                msg += `  Hech qanday o'zgarish yo'q\n`;
                                            } else {
                                                adjustments.slice(-10).reverse().forEach(a => {
                                                    const date = new Date(a.date).toLocaleDateString();
                                                    const sign = a.type === 'add' ? '+' : '-';
                                                    msg += `  ${sign}${a.amount.toLocaleString()} (${a.reason}) - ${date}\n`;
                                                });
                                            }

                                            msg += `\n⏱️ ISH TARIXI (oxirgi 7 kun):\n`;
                                            if (history.length === 0) {
                                                msg += `  Hech qanday tarix yo'q\n`;
                                            } else {
                                                history.slice(-7).reverse().forEach(h => {
                                                    const workH = Math.floor(h.total_work_seconds / 3600);
                                                    const workM = Math.floor((h.total_work_seconds % 3600) / 60);
                                                    const breakH = Math.floor((h.total_break_seconds || 0) / 3600);
                                                    const breakM = Math.floor(((h.total_break_seconds || 0) % 3600) / 60);
                                                    msg += `  📅 ${h.date}: Ish ${workH}s ${workM}m, Dam ${breakH}s ${breakM}m\n`;
                                                });
                                            }

                                            alert(msg);
                                        }}
                                    >
                                        <Clock size={14} /> Tarixni Ko'rish
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {activeTab === 'map' ? (
                    <div style={{ flex: 1, minHeight: '500px', borderRadius: '12px', overflow: 'hidden', border: '1px solid #ddd', position: 'relative' }}>
                        <LiveMap
                            markers={mapMarkers}
                        // Pass route history of selected driver? For now just markers.
                        />
                        {/* Map Legend */}
                        <div style={{ position: 'absolute', bottom: '20px', left: '20px', background: 'white', padding: '10px', borderRadius: '8px', zIndex: 1000, fontSize: '0.7rem', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981' }}></div> Harakatda (Yashil)</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 8, height: 8, borderRadius: '50%', background: '#3B82F6' }}></div> Yuk Ortish (Ko'k)</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 8, height: 8, borderRadius: '50%', background: '#F59E0B' }}></div> Tanaffus (Sariq)</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><div style={{ width: 8, height: 8, borderRadius: '50%', background: '#EF4444' }}></div> Muammo/Idle (Qizil)</div>
                        </div>
                    </div>
                ) : activeTab === 'expenses' ? (
                    <div className="fade-in" style={{ flex: 1, padding: '1rem', overflowY: 'auto' }}>

                        {/* Financial Summary Section */}
                        <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
                            <h2 className="text-xl font-bold mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <TrendingUp size={24} /> Moliyaviy Hisobot
                            </h2>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                                {(() => {
                                    // Calculate totals
                                    let totalRevenue = 0;
                                    let totalExpenses = 0;
                                    let fuelExpenses = 0;
                                    let maintenanceExpenses = 0;
                                    let otherExpenses = 0;

                                    db.users.filter(u => u.role === 'driver').forEach(driver => {
                                        // Revenue = today's earnings
                                        totalRevenue += driver.today_log?.total_earned || 0;

                                        // Expenses from logs (if we had expense tracking)
                                        // For now, estimate based on fuel consumption
                                        if (driver.vehicle) {
                                            const fuelUsed = (driver.vehicle.fuel_tank || 60) - (driver.vehicle.fuel_level || 0);
                                            const fuelCost = fuelUsed * (settings.fuel_price_per_liter || 12000);
                                            fuelExpenses += fuelCost;
                                            totalExpenses += fuelCost;
                                        }
                                    });

                                    const profit = totalRevenue - totalExpenses;
                                    const profitMargin = totalRevenue > 0 ? ((profit / totalRevenue) * 100).toFixed(1) : 0;

                                    return (
                                        <>
                                            <div style={{ background: 'rgba(255,255,255,0.2)', padding: '1rem', borderRadius: '8px' }}>
                                                <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Jami Daromad</div>
                                                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', marginTop: '0.5rem' }}>
                                                    {totalRevenue.toLocaleString()} UZS
                                                </div>
                                            </div>

                                            <div style={{ background: 'rgba(255,255,255,0.2)', padding: '1rem', borderRadius: '8px' }}>
                                                <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Jami Xarajat</div>
                                                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', marginTop: '0.5rem' }}>
                                                    {totalExpenses.toLocaleString()} UZS
                                                </div>
                                                <div style={{ fontSize: '0.7rem', marginTop: '0.3rem', opacity: 0.8 }}>
                                                    ⛽ Yonilg'i: {fuelExpenses.toLocaleString()}
                                                </div>
                                            </div>

                                            <div style={{ background: profit >= 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)', padding: '1rem', borderRadius: '8px' }}>
                                                <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Foyda</div>
                                                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', marginTop: '0.5rem' }}>
                                                    {profit >= 0 ? '+' : ''}{profit.toLocaleString()} UZS
                                                </div>
                                                <div style={{ fontSize: '0.7rem', marginTop: '0.3rem', opacity: 0.8 }}>
                                                    Margin: {profitMargin}%
                                                </div>
                                            </div>

                                            <div style={{ background: 'rgba(255,255,255,0.2)', padding: '1rem', borderRadius: '8px' }}>
                                                <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Faol Haydovchilar</div>
                                                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', marginTop: '0.5rem' }}>
                                                    {db.users.filter(u => u.role === 'driver' && ['working', 'loading'].includes(u.status)).length} / {db.users.filter(u => u.role === 'driver').length}
                                                </div>
                                            </div>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Driver Expense Cards */}
                        <h3 className="font-bold mb-3" style={{ fontSize: '1.1rem' }}>Haydovchilar bo'yicha</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                            {db.users.filter(u => u.role === 'driver' && u.vehicle).map(driver => {
                                // Calculate driver's profit
                                const driverRevenue = driver.today_log?.total_earned || 0;
                                const fuelUsed = (driver.vehicle.fuel_tank || 60) - (driver.vehicle.fuel_level || 0);
                                const fuelCost = fuelUsed * (settings.fuel_price_per_liter || 12000);
                                const driverProfit = driverRevenue - fuelCost;

                                return (
                                    <div key={driver.id} className="card" style={{ padding: '1rem' }}>
                                        <div className="flex-between">
                                            <div>
                                                <h3 className="font-bold">{driver.name}</h3>
                                                <span className="text-xs text-light">{driver.vehicle.model} | {driver.vehicle.number}</span>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontSize: '0.9rem', fontWeight: 'bold', color: driverProfit >= 0 ? '#10B981' : '#EF4444' }}>
                                                    {driverProfit >= 0 ? '+' : ''}{driverProfit.toLocaleString()} UZS
                                                </div>
                                                <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>Bugungi foyda</div>
                                            </div>
                                        </div>

                                        {/* Fuel Gauge */}
                                        <div style={{ marginTop: '1rem', background: '#eee', borderRadius: '8px', height: '20px', position: 'relative', overflow: 'hidden' }}>
                                            <div style={{
                                                width: `${(driver.vehicle.fuel_level / driver.vehicle.fuel_tank) * 100}%`,
                                                background: driver.vehicle.fuel_level < 20 ? '#EF4444' : '#10B981',
                                                height: '100%',
                                                transition: 'all 0.5s'
                                            }}></div>
                                            <span style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', fontSize: '0.7rem', fontWeight: 'bold' }}>
                                                {driver.vehicle.fuel_level.toFixed(1)} / {driver.vehicle.fuel_tank} L
                                            </span>
                                        </div>

                                        <div className="flex-between" style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}>
                                            <span>Yurgan yo'li: <b>{(driver.vehicle.total_km || 0).toFixed(1)} km</b></span>
                                            <span>Sarf: <b>{driver.vehicle.consumption}L/100</b></span>
                                        </div>

                                        {/* Maintenance Alert */}
                                        {(driver.vehicle.total_km - (driver.vehicle.last_to_km || 0)) > 5000 && (
                                            <div style={{ marginTop: '0.5rem', padding: '5px', background: '#FEF2F2', border: '1px solid #FECDD3', color: '#DC2626', fontSize: '0.7rem', borderRadius: '4px' }}>
                                                🔧 Moy almashtirish vaqti keldi!
                                            </div>
                                        )}

                                        {/* Actions */}
                                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                                            <button
                                                className="btn btn-primary"
                                                style={{ flex: 1, fontSize: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                                                onClick={() => {
                                                    const amount = prompt("Qancha litr quyildi?", "50");
                                                    if (amount) {
                                                        const cost = prompt("Narxi qancha (jami)?", "500000");
                                                        import('../utils/storage').then(m => m.StorageService.logExpense(driver.id, 'fuel', Number(cost), Number(amount), 'Zapravka'));
                                                    }
                                                }}
                                            >
                                                <Fuel size={14} /> Quyish
                                            </button>
                                            <button
                                                className="btn btn-outline"
                                                style={{ flex: 1, fontSize: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                                                onClick={() => {
                                                    const type = prompt("Xarajat turi (remont / jarima)?", "remont");
                                                    if (type) {
                                                        const cost = prompt("Narxi?", "100000");
                                                        // Navigate removed as it should be top-level and isn't used here.
                                                        StorageService.logExpense(driver.id, type, Number(cost), 0, 'Admin kiritdi');
                                                    }
                                                }}
                                            >
                                                <Wrench size={14} /> Xarajat
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : activeTab === 'history' ? (
                    <div className="fade-in" style={{ flex: 1, padding: '1rem', overflowY: 'auto' }}>
                        <h2 className="text-xl font-bold mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Clock size={24} /> Barcha Tarix
                        </h2>

                        {/* All Salary Adjustments */}
                        <div className="card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                            <h3 className="font-bold mb-3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <DollarSign size={18} /> Oylik O'zgarishlar Tarixi
                            </h3>
                            <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                                {(() => {
                                    const allAdjustments = [];
                                    db.users.filter(u => u.role === 'driver').forEach(driver => {
                                        (driver.salary_adjustments || []).forEach(adj => {
                                            allAdjustments.push({ ...adj, driverName: driver.name, driverId: driver.id });
                                        });
                                    });
                                    allAdjustments.sort((a, b) => b.date - a.date);

                                    if (allAdjustments.length === 0) {
                                        return <p className="text-light text-sm">Hech qanday o'zgarish yo'q</p>;
                                    }

                                    return allAdjustments.map((adj, i) => (
                                        <div key={i} style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            padding: '12px',
                                            background: i % 2 === 0 ? '#F9FAFB' : 'white',
                                            borderRadius: '8px',
                                            marginBottom: '8px',
                                            border: '1px solid #E5E7EB'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <div style={{
                                                    width: '40px',
                                                    height: '40px',
                                                    borderRadius: '50%',
                                                    background: adj.type === 'add' ? '#D1FAE5' : '#FEE2E2',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center'
                                                }}>
                                                    {adj.type === 'add' ? <TrendingUp size={18} color="#10B981" /> : <TrendingDown size={18} color="#EF4444" />}
                                                </div>
                                                <div>
                                                    <div className="font-bold">{adj.driverName}</div>
                                                    <div className="text-xs text-light">{adj.reason}</div>
                                                </div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{
                                                    fontWeight: 'bold',
                                                    color: adj.type === 'add' ? '#10B981' : '#EF4444',
                                                    fontSize: '1.1rem'
                                                }}>
                                                    {adj.type === 'add' ? '+' : '-'}{adj.amount.toLocaleString()} UZS
                                                </div>
                                                <div className="text-xs text-light">
                                                    {new Date(adj.date).toLocaleDateString()} {new Date(adj.date).toLocaleTimeString()}
                                                </div>
                                            </div>
                                        </div>
                                    ));
                                })()}
                            </div>
                        </div>

                        {/* All Work History */}
                        <div className="card" style={{ padding: '1.5rem' }}>
                            <h3 className="font-bold mb-3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Activity size={18} /> Ish Tarixi (Haydovchilar bo'yicha)
                            </h3>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                                {db.users.filter(u => u.role === 'driver').map(driver => (
                                    <div key={driver.id} style={{ background: '#F9FAFB', padding: '1rem', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
                                        <h4 className="font-bold mb-2">{driver.name}</h4>
                                        {driver.work_history && driver.work_history.length > 0 ? (
                                            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                                {driver.work_history.slice(-7).reverse().map((h, i) => {
                                                    const workH = Math.floor((h.total_work_seconds || 0) / 3600);
                                                    const workM = Math.floor(((h.total_work_seconds || 0) % 3600) / 60);
                                                    const breakH = Math.floor((h.total_break_seconds || 0) / 3600);
                                                    const breakM = Math.floor(((h.total_break_seconds || 0) % 3600) / 60);
                                                    const loadH = Math.floor((h.total_loading_seconds || 0) / 3600);
                                                    const loadM = Math.floor(((h.total_loading_seconds || 0) % 3600) / 60);
                                                    return (
                                                        <div key={i} style={{
                                                            padding: '8px',
                                                            background: 'white',
                                                            borderRadius: '4px',
                                                            marginBottom: '4px',
                                                            fontSize: '0.8rem'
                                                        }}>
                                                            <div className="font-bold">{h.date}</div>
                                                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                                                                <span style={{ color: '#10B981' }}>⏱️ Ish: {workH}s {workM}m</span>
                                                                <span style={{ color: '#F59E0B' }}>☕ Dam: {breakH}s {breakM}m</span>
                                                                <span style={{ color: '#3B82F6' }}>🚚 Yuk: {loadH}s {loadM}m</span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-light">Tarix yo'q</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : activeTab === 'legal' ? (
                    <div className="fade-in" style={{ flex: 1, padding: '2rem', overflowY: 'auto' }}>
                        <div className="card" style={{ maxWidth: '800px', margin: '0 auto', padding: '2rem' }}>
                            <h2 className="text-xl font-bold mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FileText size={24} /> Elektron Shartnoma (Ommaviy Oferta)
                            </h2>
                            <p className="text-sm text-light mb-4">
                                Bu matn barcha haydovchilar va login oynasida ko'rinadi.
                            </p>

                            <textarea
                                id="contract-editor"
                                className="input"
                                style={{ width: '100%', height: '300px', fontFamily: 'monospace', fontSize: '0.9rem', marginBottom: '1rem' }}
                                defaultValue={settings.public_contract}
                            />

                            <div className="flex justify-end mt-4">
                                <button
                                    className="btn btn-primary"
                                    onClick={() => {
                                        const txt = document.getElementById('contract-editor').value;
                                        import('../utils/storage').then(m => {
                                            m.StorageService.updateSettings({ public_contract: txt });
                                            alert('Shartnoma yangilandi!');
                                        });
                                    }}
                                >
                                    Saqlash va E'lon qilish
                                </button>
                            </div>
                        </div>
                    </div>
                ) : activeTab === 'settings' ? (
                    <div className="fade-in" style={{ flex: 1, padding: '1.5rem', overflowY: 'auto' }}>
                        <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                            <Settings size={24} /> Tizim Sozlamalari
                        </h2>

                        <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
                            {/* SMS Settings */}
                            <div className="card" style={{ padding: '1.5rem' }}>
                                <h3 className="font-bold mb-4 flex items-center gap-2">
                                    <FileText size={20} className="text-primary" /> SMS Xizmati (Eskiz.uz)
                                </h3>
                                <div className="flex-col gap-4">
                                    <div>
                                        <label className="text-xs text-light mb-1 block">Eskiz.uz Email</label>
                                        <input
                                            type="email"
                                            defaultValue={settings.sms_email || ''}
                                            id="set-sms-email"
                                            className="input"
                                            placeholder="example@mail.com"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-light mb-1 block">Eskiz.uz Parol</label>
                                        <input
                                            type="password"
                                            defaultValue={settings.sms_password || ''}
                                            id="set-sms-pass"
                                            className="input"
                                            placeholder="******"
                                        />
                                    </div>
                                    <button
                                        className="btn btn-primary"
                                        style={{ marginTop: '1rem' }}
                                        onClick={() => {
                                            const email = document.getElementById('set-sms-email').value;
                                            const pass = document.getElementById('set-sms-pass').value;
                                            StorageService.updateSettings({ sms_email: email, sms_password: pass });
                                            alert('SMS sozlamalari saqlandi!');
                                            window.location.reload();
                                        }}
                                    >
                                        Saqlash
                                    </button>
                                </div>
                                <p className="text-xs text-light mt-4 italic">
                                    * SMS xizmati orqali ro'yxatdan o'tishda tasdiqlash kodlari yuboriladi.
                                    Malumot kiritilmasa, tizim TEST rejimida ishlaydi.
                                </p>
                            </div>

                            {/* Contract Settings */}
                            <div className="card" style={{ padding: '1.5rem' }}>
                                <h3 className="font-bold mb-4 flex items-center gap-2">
                                    <FileText size={20} className="text-primary" /> Ommaviy Shartnoma
                                </h3>
                                <textarea
                                    id="set-contract"
                                    className="input"
                                    style={{ width: '100%', height: '150px', fontSize: '0.85rem', lineHeight: '1.4' }}
                                    defaultValue={settings.public_contract}
                                />
                                <button
                                    className="btn btn-outline"
                                    style={{ marginTop: '1rem', width: '100%' }}
                                    onClick={() => {
                                        const txt = document.getElementById('set-contract').value;
                                        StorageService.updateSettings({ public_contract: txt });
                                        alert('Shartnoma yangilandi!');
                                    }}
                                >
                                    Shartnomani Saqlash
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div style={{ flex: 1, padding: '2rem', textAlign: 'center', color: '#888' }}>
                        Hisobotlar bo'limi (Tez kunda)
                    </div>
                )}
            </div>
        </div>
    );
}
