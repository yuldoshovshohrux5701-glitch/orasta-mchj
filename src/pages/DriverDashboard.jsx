import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWork } from '../context/WorkContext';
import {
    MapPin, Play, Pause, Square, Power, Truck,
    Coffee, Clock, Users, Camera, Activity, DollarSign, FileText, AlertTriangle
} from 'lucide-react';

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
        arriveAtWork, startSession, startLoading, pauseWork, endDay,
        speed, gpsError
    } = useWork();

    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('work');

    if (!user) return (
        <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <p>Yuklanmoqda...</p>
        </div>
    );

    const { status = 'idle', today_log } = user;
    const earned = today_log?.total_earned || 0;
    const seconds = today_log?.total_seconds || 0;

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

    const renderWorkTab = () => (
        <div className="fade-in flex-col gap-4" style={{ width: '100%' }}>
            {/* Earnings Card */}
            <div className="card" style={{ padding: '1.5rem', background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', color: 'white', border: 'none' }}>
                <div className="flex-between">
                    <div>
                        <div className="text-sm" style={{ opacity: 0.9 }}>Bugun</div>
                        <div className="text-3xl font-bold">{formatCurrency(earned)}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <div className="text-sm" style={{ opacity: 0.9 }}>Vaqt</div>
                        <div className="text-xl font-bold">{formatTime(seconds)}</div>
                    </div>
                </div>
            </div>

            {/* Workflow States */}
            {status === 'idle' && (
                <div className="card text-center" style={{ padding: '2.5rem 1.5rem' }}>
                    <div style={{ margin: '0 auto 1.5rem', width: '64px', height: '64px', background: '#ECFDF5', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10B981' }}>
                        <MapPin size={32} />
                    </div>
                    <h3 className="font-bold text-lg mb-2">Ishni boshlash</h3>
                    <p className="text-sm text-light mb-6">Ish vaqtini hisoblashni boshlash uchun "Ishga Keldim" tugmasini bosing.</p>
                    <button
                        onClick={() => {
                            const btn = document.activeElement;
                            const originalHtml = btn.innerHTML;
                            btn.innerHTML = '<span>GPS qidirilmoqda...</span>';
                            btn.disabled = true;

                            navigator.geolocation.getCurrentPosition(
                                (pos) => {
                                    arriveAtWork([pos.coords.latitude, pos.coords.longitude]);
                                    btn.innerHTML = originalHtml;
                                    btn.disabled = false;
                                },
                                (err) => {
                                    alert("GPS xatoligi: Joylashuvni aniqlab bo'lmadi. Iltimos GPSni yoqing.");
                                    btn.innerHTML = originalHtml;
                                    btn.disabled = false;
                                },
                                { enableHighAccuracy: true, timeout: 10000 }
                            );
                        }}
                        className="btn btn-primary"
                        style={{ width: '100%', padding: '1.25rem' }}
                    >
                        Ishga Keldim (GPS)
                    </button>
                </div>
            )}

            {status === 'arrived' && (
                <div className="card text-center" style={{ padding: '2.5rem 1.5rem' }}>
                    <h3 className="mb-2 text-primary text-xl font-bold">Xush kelibsiz!</h3>
                    <p className="mb-6 text-light text-sm">Siz ish joyidasiz. Hisobni boshlaymizmi?</p>
                    <button onClick={startSession} className="btn" style={{ width: '100%', padding: '1.25rem', background: '#10B981', color: 'white' }}>
                        <Play size={24} className="mr-2" />
                        Ishni Boshlash
                    </button>
                </div>
            )}

            {(status === 'working' || status === 'loading' || status === 'paused_idle') && (
                <div className="flex-col gap-4">
                    <div className="card flex-center flex-col" style={{ padding: '1rem', border: '1px dashed var(--primary)' }}>
                        {status === 'loading' ? (
                            <span className="text-blue-500 font-bold flex items-center gap-2"><Truck /> YUK ORTISH REJIMI</span>
                        ) : (
                            <span className="text-green-500 font-bold flex items-center gap-2"><Play /> ISH DAVOM ETMOQDA</span>
                        )}
                        <span className="text-light text-xs mt-1">Hozirgi tezlik: {speed?.toFixed(1) || 0} m/s</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        {status !== 'loading' && (
                            <button onClick={startLoading} className="btn" style={{ padding: '1rem', background: '#3B82F6', color: 'white' }}>
                                <Truck size={20} /> Yuk Ortish
                            </button>
                        )}
                        {status === 'loading' && (
                            <button onClick={startSession} className="btn" style={{ padding: '1rem', background: '#10B981', color: 'white' }}>
                                <Play size={20} /> Davom
                            </button>
                        )}
                        <button onClick={pauseWork} className="btn" style={{ padding: '1rem', background: '#F59E0B', color: 'white' }}>
                            <Coffee size={20} /> Tanaffus
                        </button>
                    </div>

                    <button onClick={() => {
                        if (confirm('Ish kunini yakunlaysizmi?')) endDay();
                    }} className="btn" style={{ padding: '1rem', background: '#EF4444', color: 'white', width: '100%', marginTop: '0.5rem' }}>
                        <Square size={20} className="mr-2" /> Kunni Yakunlash
                    </button>
                </div>
            )}

            {status === 'paused' && (
                <div className="card text-center" style={{ padding: '2.5rem 1.5rem' }}>
                    <Coffee size={40} style={{ margin: '0 auto 1rem', color: '#F59E0B' }} />
                    <h3 className="mb-2 text-xl font-bold">Tanaffusdasiz</h3>
                    <p className="text-sm text-light mb-6">Ishga qaytishga tayyor bo'lsangiz tugmani bosing.</p>
                    <button onClick={startSession} className="btn btn-primary" style={{ width: '100%', padding: '1.25rem' }}>
                        <Play size={24} className="mr-2" /> Ishni Davom Ettirish
                    </button>
                    <button onClick={() => { if (confirm('Ish kunini yakunlaysizmi?')) endDay(); }} className="btn btn-outline mt-4" style={{ width: '100%', padding: '1rem' }}>
                        Kunni Yakunlash
                    </button>
                </div>
            )}

            {status === 'finished' && (
                <div className="card text-center" style={{ padding: '3rem 1.5rem' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✅</div>
                    <h3 className="text-2xl font-bold mb-2">Bugun Ish Yakunlandi</h3>
                    <div className="text-3xl font-bold text-primary mt-4">{formatCurrency(earned)}</div>
                    <p className="text-xs text-light uppercase tracking-widest mt-1">Bugungi daromad</p>
                </div>
            )}
        </div>
    );

    const renderHistoryTab = () => (
        <div className="fade-in flex-col gap-4">
            <h2 className="text-xl font-bold mb-2 flex items-center gap-2">
                <Clock size={24} className="text-primary" /> Tarix
            </h2>

            <div className="card" style={{ padding: '1.25rem' }}>
                <h3 className="font-bold mb-4 flex items-center gap-2 text-sm border-b pb-2">
                    <Activity size={16} /> Ish soatlari
                </h3>
                {user.work_history && user.work_history.length > 0 ? (
                    user.work_history.slice(-7).reverse().map((h, i) => {
                        const wH = Math.floor((h.total_work_seconds || 0) / 3600);
                        const wM = Math.floor(((h.total_work_seconds || 0) % 3600) / 60);
                        const bH = Math.floor((h.total_break_seconds || 0) / 3600);
                        const bM = Math.floor(((h.total_break_seconds || 0) % 3600) / 60);
                        return (
                            <div key={i} style={{ padding: '12px', background: i % 2 === 0 ? '#F9FAFB' : '#fff', borderRadius: '8px', marginBottom: '8px', border: '1px solid #eee' }}>
                                <div className="font-bold text-sm mb-2">{h.date}</div>
                                <div className="flex justify-between text-xs">
                                    <span style={{ color: '#10B981', display: 'flex', alignItems: 'center', gap: '4px' }}>⏱️ Ish: {wH}s {wM}m</span>
                                    <span style={{ color: '#F59E0B', display: 'flex', alignItems: 'center', gap: '4px' }}>☕ Dam: {bH}s {bM}m</span>
                                </div>
                            </div>
                        );
                    })
                ) : <p className="text-xs text-light text-center p-8">Sizda hali ish tarixi mavjud emas</p>}
            </div>

            <div className="card" style={{ padding: '1.25rem' }}>
                <h3 className="font-bold mb-4 flex items-center gap-2 text-sm border-b pb-2">
                    <DollarSign size={16} /> To'lovlar tarixi
                </h3>
                {user.salary_adjustments && user.salary_adjustments.length > 0 ? (
                    user.salary_adjustments.slice(-10).reverse().map((adj, i) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px', background: adj.type === 'add' ? '#F0FDF4' : '#FEF2F2', borderRadius: '8px', marginBottom: '8px', border: `1px solid ${adj.type === 'add' ? '#DCFCE7' : '#FEE2E2'}` }}>
                            <div>
                                <div style={{ fontWeight: 'bold', color: adj.type === 'add' ? '#15803D' : '#B91C1C', fontSize: '0.9rem' }}>
                                    {adj.type === 'add' ? '+' : '-'}{adj.amount.toLocaleString()} UZS
                                </div>
                                <div className="text-xs text-light mt-1">{adj.reason}</div>
                            </div>
                            <div style={{ textAlign: 'right', fontSize: '0.7rem', color: '#666' }}>{new Date(adj.date).toLocaleDateString()}</div>
                        </div>
                    ))
                ) : <p className="text-xs text-light text-center p-8">To'lovlar tarixi bo'sh</p>}
            </div>
        </div>
    );

    const renderProfileTab = () => (
        <div className="fade-in flex-col gap-4">
            <div className="card text-center" style={{ padding: '2rem 1.5rem' }}>
                <div style={{ position: 'relative', width: '120px', height: '120px', margin: '0 auto 1.5rem' }}>
                    {user.profile_picture ? (
                        <img
                            src={user.profile_picture}
                            style={{ width: '120px', height: '120px', borderRadius: '50%', objectFit: 'cover', border: '4px solid var(--primary)', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}
                        />
                    ) : (
                        <div style={{ width: '120px', height: '120px', borderRadius: '50%', background: '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', color: '#9CA3AF', border: '2px dashed #D1D5DB' }}>👤</div>
                    )}
                    <label style={{ position: 'absolute', bottom: '4px', right: '4px', background: 'var(--primary)', color: '#fff', width: '36px', height: '36px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', border: '3px solid #fff', boxShadow: '0 2px 5px rgba(0,0,0,0.2)' }}>
                        <Camera size={18} />
                        <input type="file" onChange={handleImageUpload} style={{ display: 'none' }} />
                    </label>
                </div>
                <h2 className="text-2xl font-bold">{user.name}</h2>
                <p className="text-light mt-1">{user.phone}</p>

                <div style={{ marginTop: '2rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div style={{ padding: '1rem', background: '#F9FAFB', borderRadius: '12px', border: '1px solid #eee' }}>
                        <div className="text-xs text-light mb-1">Baza Maosh</div>
                        <div className="font-bold" style={{ fontSize: '0.9rem' }}>{formatCurrency(user.salary_base || 0)}</div>
                    </div>
                    <div style={{ padding: '1rem', background: '#F9FAFB', borderRadius: '12px', border: '1px solid #eee' }}>
                        <div className="text-xs text-light mb-1">ID raqam</div>
                        <div className="font-bold" style={{ fontSize: '0.9rem' }}>#{user.id ? user.id.toString().slice(-6) : '---'}</div>
                    </div>
                </div>
            </div>

            <div className="card" style={{ padding: '1.25rem' }}>
                <h3 className="font-bold mb-4 flex items-center gap-2">
                    <Activity size={18} /> Shaxsiy ma'lumotlar
                </h3>
                <div className="flex-col gap-3">
                    <div className="flex justify-between border-b pb-2 text-sm">
                        <span className="text-light">Lavozim</span>
                        <span className="font-medium">Haydovchi</span>
                    </div>
                    <div className="flex justify-between border-b pb-2 text-sm">
                        <span className="text-light">Ro'yxatdan o'tgan</span>
                        <span className="font-medium">Yanvar, 2026</span>
                    </div>
                </div>
                <button className="btn btn-outline" style={{ width: '100%', marginTop: '1.5rem' }} onClick={() => {
                    import('../utils/storage').then(m => alert(m.StorageService.getSettings().public_contract));
                }}>
                    <FileText size={18} /> Shartnomani o'qish
                </button>
            </div>

            <button
                onClick={() => { logout(); navigate('/login'); }}
                className="btn"
                style={{ width: '100%', background: '#FEF2F2', color: '#DC2626', border: '1px solid #FEE2E2', padding: '1rem' }}
            >
                <Power size={18} /> Tizimdan chiqish
            </button>
        </div>
    );

    return (
        <div style={{
            width: '100%',
            maxWidth: '480px',
            margin: '0 auto',
            height: '100vh',
            background: '#F3F4F6',
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
        }}>
            {/* Header Sticky */}
            <div style={{
                background: '#fff',
                padding: '1rem 1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid #E5E7EB',
                boxShadow: '0 2px 5px rgba(0,0,0,0.02)',
                zIndex: 10
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                        {user.name.charAt(0)}
                    </div>
                    <div>
                        <div className="text-xs text-light" style={{ lineHeight: 1 }}>Assalomu alaykum</div>
                        <div className="font-bold" style={{ fontSize: '1rem' }}>{user.name}</div>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ padding: '4px 10px', background: '#ECFDF5', color: '#047857', borderRadius: '20px', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase' }}>
                        {status}
                    </div>
                    <button
                        onClick={() => { if (confirm('Tizimdan chiqmoqchimisiz?')) { logout(); navigate('/login'); } }}
                        style={{ background: '#FEF2F2', border: '1px solid #FEE2E2', color: '#EF4444', padding: '6px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <Power size={18} />
                    </button>
                </div>
            </div>

            {/* Scrollable Content */}
            <div style={{
                flex: 1,
                overflowY: 'auto',
                padding: '1.25rem',
                paddingBottom: '100px', // Extra padding for footer
                scrollbarWidth: 'none'
            }}>
                {/* GPS Status Alert Banner */}
                {gpsError && (
                    <div style={{
                        background: '#EF4444',
                        color: 'white',
                        padding: '10px 15px',
                        borderRadius: '12px',
                        marginBottom: '1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        fontSize: '0.85rem',
                        fontWeight: '500',
                        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                        animation: 'pulse 2s infinite'
                    }}>
                        <AlertTriangle size={20} />
                        <span>{gpsError}</span>
                    </div>
                )}

                {activeTab === 'work' && renderWorkTab()}
                {activeTab === 'history' && renderHistoryTab()}
                {activeTab === 'profile' && renderProfileTab()}
            </div>

            {/* Bottom Nav Absolute to Container */}
            <div style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                background: 'rgba(255, 255, 255, 0.95)',
                backdropFilter: 'blur(10px)',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                padding: '12px 10px 24px', // Extra bottom for iOS home bar
                borderTop: '1px solid #E5E7EB',
                zIndex: 100
            }}>
                <button
                    onClick={() => setActiveTab('work')}
                    style={{ background: 'none', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', cursor: 'pointer', transition: '0.3s' }}
                >
                    <div style={{ color: activeTab === 'work' ? 'var(--primary)' : '#9CA3AF' }}>
                        <Play size={22} fill={activeTab === 'work' ? 'var(--primary)' : 'none'} />
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'work' ? '600' : '400', color: activeTab === 'work' ? 'var(--primary)' : '#6B7280' }}>Ish</span>
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    style={{ background: 'none', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', cursor: 'pointer', transition: '0.3s' }}
                >
                    <div style={{ color: activeTab === 'history' ? 'var(--primary)' : '#9CA3AF' }}>
                        <Clock size={22} />
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'history' ? '600' : '400', color: activeTab === 'history' ? 'var(--primary)' : '#6B7280' }}>Tarix</span>
                </button>
                <button
                    onClick={() => setActiveTab('profile')}
                    style={{ background: 'none', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', cursor: 'pointer', transition: '0.3s' }}
                >
                    <div style={{ color: activeTab === 'profile' ? 'var(--primary)' : '#9CA3AF' }}>
                        <Users size={22} />
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: activeTab === 'profile' ? '600' : '400', color: activeTab === 'profile' ? 'var(--primary)' : '#6B7280' }}>Profil</span>
                </button>
            </div>
        </div>
    );
}
