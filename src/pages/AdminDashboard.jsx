import { useState, useEffect } from 'react';
import { useWork } from '../context/WorkContext';
import { StorageService } from '../utils/storage';
import { DollarSign, Clock, Search, Settings, Users, FileText, RefreshCw, LogOut, Trash2, TrendingUp, TrendingDown, CheckCircle, UserPlus } from 'lucide-react';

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
        const elapsedMs = Date.now() - driver.current_session.start;
        const elapsedSeconds = Math.floor(elapsedMs / 1000);
        return storedSeconds + elapsedSeconds;
    }

    return storedSeconds;
};

// Calculate live earnings for active sessions
const getLiveEarnings = (driver, settings) => {
    if (!driver) return 0;

    // Get stored earnings
    const storedEarnings = driver.today_log?.total_earned || 0;

    // If driver is working or loading, calculate additional earnings
    if (['working', 'loading'].includes(driver.status) && driver.current_session?.start) {
        const elapsedMs = Date.now() - driver.current_session.start;
        const elapsedSeconds = Math.floor(elapsedMs / 1000);

        // Calculate dynamic rate (same logic as WorkContext)
        const stats = StorageService.getMonthlyStats(driver.id);
        const targetTotal = (driver.salary_base || 0) + (stats.totalAdjustments || 0);
        const alreadyEarned = stats.totalEarned || 0;
        const remainingToEarn = Math.max(0, targetTotal - alreadyEarned);

        const now = new Date();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
        const remainingSeconds = remainingDays * (settings.daily_hours || 8) * 3600;

        let dynamicRate = remainingSeconds > 0 ? remainingToEarn / remainingSeconds : 0;
        if (dynamicRate > 50) dynamicRate = 50;

        const additionalEarnings = elapsedSeconds * dynamicRate;

        return storedEarnings + additionalEarnings;
    }

    return storedEarnings;
};

export default function AdminDashboard() {
    const { user, logout } = useWork();
    const [activeTab, setActiveTab] = useState('list'); // list | history | settings | legal
    const [editingUser, setEditingUser] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [db, setDb] = useState(StorageService.getDB());
    const [settings, setSettings] = useState(StorageService.getSettings());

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
            default: return '#9CA3AF';
        }
    };

    return (
        <div style={{ minHeight: '100vh', background: '#F9FAFB', display: 'flex', flexDirection: 'column' }}>

            {/* Header */}
            <div style={{ background: '#fff', padding: '1rem', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, zIndex: 10 }}>
                <div>
                    <h1 style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--primary)' }}>Orasta Avto - Admin</h1>
                    <div style={{ fontSize: '0.7rem', color: '#666' }}>Boshqaruv Paneli</div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={() => window.location.reload()} className="btn btn-outline" style={{ padding: '8px' }} title="Yangilash">
                        <RefreshCw size={18} />
                    </button>
                    <button onClick={logout} className="btn btn-outline" style={{ padding: '8px', color: '#EF4444', borderColor: '#EF4444' }}>
                        <LogOut size={18} /> Chiqish
                    </button>
                </div>
            </div>

            {/* Top Stats */}
            <div style={{ padding: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                <div className="card" style={{ padding: '1rem', border: 'none', background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', color: 'white' }}>
                    <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Faol Haydovchilar</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{activeNow} / {drivers.length}</div>
                </div>
                <div className="card" style={{ padding: '1rem', border: 'none', background: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)', color: 'white' }}>
                    <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Jami Yuklar (Bugun)</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{totalLoads} ta</div>
                </div>
                <div className="card" style={{ padding: '1rem', border: 'none', background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', color: 'white' }}>
                    <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Jami To'lovlar (Bugun)</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{formatCurrency(totalEarned)}</div>
                </div>
            </div>

            {/* Tabs */}
            <div style={{ padding: '0 1rem', display: 'flex', gap: '8px', overflowX: 'auto', marginBottom: '1rem' }}>
                {[
                    { id: 'list', label: 'Ro\'yxat', icon: Users },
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
                                    window.location.reload();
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
                                            <div className="font-bold">{d.name}</div>
                                            <div style={{ fontSize: '0.8rem', color: '#666' }}>{d.phone}</div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontSize: '0.7rem', fontWeight: 'bold', color: getStatusColor(d.status) }}>{d.status.toUpperCase()}</div>
                                            <div style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>{formatCurrency(getLiveEarnings(d, settings))}</div>
                                        </div>
                                    </div>

                                    {/* Today's Work Summary - Real-time */}
                                    {d.today_log && d.today_log.total_seconds > 0 && (
                                        <div style={{
                                            background: 'linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 100%)',
                                            padding: '0.75rem',
                                            borderRadius: '8px',
                                            marginBottom: '1rem',
                                            border: '1px solid #BAE6FD'
                                        }}>
                                            <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#0369A1', marginBottom: '0.5rem' }}>
                                                Bugungi Ish Hisoboti
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                                                <div>
                                                    <div style={{ color: '#666', fontSize: '0.7rem' }}>Sana</div>
                                                    <div style={{ fontWeight: 'bold', color: '#0369A1' }}>{d.today_log.date}</div>
                                                </div>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ color: '#666', fontSize: '0.7rem' }}>Ish Vaqti</div>
                                                    <div style={{ fontWeight: 'bold', color: '#0369A1' }}>{formatTime(getLiveDuration(d))}</div>
                                                </div>
                                                <div style={{ textAlign: 'center' }}>
                                                    <div style={{ color: '#666', fontSize: '0.7rem' }}>Yuklar</div>
                                                    <div style={{ fontWeight: 'bold', color: '#0369A1' }}>{d.today_log.total_loads || 0} ta</div>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <div style={{ color: '#666', fontSize: '0.7rem' }}>Daromad</div>
                                                    <div style={{ fontWeight: 'bold', color: '#10B981' }}>{formatCurrency(getLiveEarnings(d, settings))}</div>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', fontSize: '0.8rem', marginBottom: '1rem' }}>
                                        <div style={{ background: '#F3F4F6', padding: '0.5rem', borderRadius: '4px' }}>
                                            <div style={{ opacity: 0.7 }}>Vaqt</div>
                                            <div className="font-bold">{formatTime(getLiveDuration(d))}</div>
                                        </div>
                                        <div style={{ background: '#F3F4F6', padding: '0.5rem', borderRadius: '4px' }}>
                                            <div style={{ opacity: 0.7 }}>Yuklar</div>
                                            <div className="font-bold">{d.today_log?.total_loads || 0} ta</div>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.7rem' }} onClick={() => {
                                            const newSalary = prompt("Yangi baza oylik:", d.salary_base || 3000000);
                                            if (newSalary) {
                                                StorageService.updateUser(d.id, { salary_base: Number(newSalary) });
                                                window.location.reload();
                                            }
                                        }}>
                                            Oylikni tahrirlash
                                        </button>
                                        <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.7rem' }} onClick={() => {
                                            const amount = prompt("Bonus/Jarima summasi (ayirish uchun - ishorasi bilan):");
                                            const reason = prompt("Sabab:");
                                            if (amount && reason) {
                                                const type = Number(amount) > 0 ? 'add' : 'subtract';
                                                StorageService.addSalaryAdjustment(d.id, type, Math.abs(Number(amount)), reason);
                                                window.location.reload();
                                            }
                                        }}>
                                            Bonus/Jarima
                                        </button>
                                        <button className="btn btn-outline" style={{ padding: '8px', color: '#EF4444' }} onClick={() => {
                                            if (confirm(`${d.name}ni o'chirmoqchimisiz?`)) {
                                                StorageService.deleteUser(d.id);
                                                window.location.reload();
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
                            <h3 className="font-bold mb-4">Umumiy Ish Tarixi</h3>
                            <div className="flex-col gap-4">
                                {drivers.map(d => (
                                    <div key={d.id} style={{ borderBottom: '1px solid #eee', paddingBottom: '1rem' }}>
                                        <div className="font-bold mb-2">{d.name}</div>

                                        {/* Work History Table */}
                                        <div style={{ overflowX: 'auto', marginBottom: '1rem' }}>
                                            <table style={{ width: '100%', fontSize: '0.8rem', textAlign: 'left', borderCollapse: 'collapse' }}>
                                                <thead>
                                                    <tr style={{ background: '#F9FAFB' }}>
                                                        <th style={{ padding: '8px' }}>Sana</th>
                                                        <th style={{ padding: '8px' }}>Ish Vaqti</th>
                                                        <th style={{ padding: '8px' }}>Yuklar</th>
                                                        <th style={{ padding: '8px' }}>Daromad</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(d.work_history || []).slice(-10).reverse().map((h, i) => (
                                                        <tr key={i}>
                                                            <td style={{ padding: '8px' }}>{h.date}</td>
                                                            <td style={{ padding: '8px' }}>{formatTime(h.total_work_seconds)}</td>
                                                            <td style={{ padding: '8px' }}>{h.total_loads || 0} ta</td>
                                                            <td style={{ padding: '8px', fontWeight: 'bold' }}>{formatCurrency(h.total_earned)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Salary Adjustments */}
                                        {d.salary_adjustments && d.salary_adjustments.length > 0 && (
                                            <div style={{ marginTop: '1rem' }}>
                                                <div style={{ fontSize: '0.85rem', fontWeight: 'bold', marginBottom: '0.5rem', color: '#666' }}>
                                                    Bonus/Jarima Tarixi:
                                                </div>
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                    {d.salary_adjustments.slice(-5).reverse().map((adj, i) => (
                                                        <div key={i} style={{
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            padding: '0.5rem',
                                                            background: adj.type === 'add' ? '#F0FDF4' : '#FEF2F2',
                                                            borderRadius: '4px',
                                                            fontSize: '0.75rem'
                                                        }}>
                                                            <span>{adj.reason}</span>
                                                            <span style={{
                                                                fontWeight: 'bold',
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
        </div>
    );
}
