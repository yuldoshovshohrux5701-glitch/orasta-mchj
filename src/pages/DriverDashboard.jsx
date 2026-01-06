import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWork } from '../context/WorkContext';
import { Play, Pause, Square, Power, Truck, Coffee, ClipboardList, Clock, User, FileText, LogOut } from 'lucide-react';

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
        startSession, startLoading, stopLoading, pauseWork, endDay, resumeDay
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
    const loads = today_log?.total_loads || 0;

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
        <div style={{ width: '100%', maxWidth: '480px', margin: '0 auto', height: '100vh', background: '#F3F4F6', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>

            {/* Header */}
            <div style={{ background: '#fff', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #E5E7EB' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {user.profile_picture ? (
                        <img src={user.profile_picture} style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                        <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                            {user.name.charAt(0)}
                        </div>
                    )}
                    <div>
                        <div className="font-bold">{user.name}</div>
                        <div style={{ fontSize: '0.7rem', color: '#10B981', fontWeight: 'bold' }}>{status.toUpperCase()}</div>
                    </div>
                </div>
                <button onClick={() => { logout(); navigate('/login'); }} style={{ background: '#FEF2F2', border: '1px solid #FEE2E2', color: '#EF4444', padding: '8px', borderRadius: '8px' }}>
                    <Power size={20} />
                </button>
            </div>

            {/* Main Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '1rem', paddingBottom: '80px' }}>

                {activeTab === 'work' && (
                    <div className="fade-in flex-col gap-4">
                        {/* Summary Card */}
                        <div className="card" style={{ padding: '1.5rem', background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', color: 'white', border: 'none' }}>
                            <div className="flex-between">
                                <div>
                                    <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Daromad</div>
                                    <div style={{ fontSize: '1.8rem', fontWeight: 'bold' }}>{formatCurrency(earned)}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>Vaqt</div>
                                    <div style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>{formatTime(seconds)}</div>
                                </div>
                            </div>
                            <div style={{ marginTop: '1rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.2)', display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                                <span>Yuklar soni:</span>
                                <span className="font-bold">{loads} ta</span>
                            </div>
                        </div>

                        {/* Control Panel */}
                        {status === 'idle' && (
                            <div className="card text-center" style={{ padding: '2rem' }}>
                                <h3 className="mb-4 font-bold">Ishni boshlaysizmi?</h3>
                                <button onClick={startSession} className="btn btn-primary" style={{ width: '100%', padding: '1.25rem', fontSize: '1.2rem' }}>
                                    <Play className="mr-2" /> Boshladim
                                </button>
                            </div>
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
                                </div>

                                <button onClick={() => { if (confirm('Ish kunini yakunlaysizmi?')) endDay(); }} className="btn btn-outline" style={{ padding: '1rem', marginTop: '1rem', color: '#EF4444', borderColor: '#EF4444' }}>
                                    <Square size={20} className="mr-2" /> Ish Kunini Yakunlash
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
                    </div>
                )}

                {activeTab === 'history' && (
                    <div className="fade-in flex-col gap-4">
                        <h2 className="text-lg font-bold">Ish Tarixi</h2>
                        {user.work_history && user.work_history.length > 0 ? (
                            user.work_history.slice(-7).reverse().map((h, i) => (
                                <div key={i} className="card" style={{ padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <div className="font-bold">{h.date}</div>
                                        <div style={{ fontSize: '0.8rem', color: '#666' }}>
                                            {formatTime(h.total_work_seconds)} ish | {h.total_loads || 0} yuk
                                        </div>
                                    </div>
                                    <div className="text-primary font-bold">
                                        {formatCurrency(h.total_earned)}
                                    </div>
                                </div>
                            ))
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

            {/* Bottom Nav */}
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: '#fff', display: 'flex', borderTop: '1px solid #E5E7EB', padding: '10px 0' }}>
                <button onClick={() => setActiveTab('work')} style={{ flex: 1, background: 'none', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', color: activeTab === 'work' ? 'var(--primary)' : '#999' }}>
                    <Play size={20} /> <span style={{ fontSize: '0.7rem' }}>Ish</span>
                </button>
                <button onClick={() => setActiveTab('history')} style={{ flex: 1, background: 'none', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', color: activeTab === 'history' ? 'var(--primary)' : '#999' }}>
                    <Clock size={20} /> <span style={{ fontSize: '0.7rem' }}>Tarix</span>
                </button>
                <button onClick={() => setActiveTab('profile')} style={{ flex: 1, background: 'none', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', color: activeTab === 'profile' ? 'var(--primary)' : '#999' }}>
                    <User size={20} /> <span style={{ fontSize: '0.7rem' }}>Profil</span>
                </button>
            </div>
        </div>
    );
}
