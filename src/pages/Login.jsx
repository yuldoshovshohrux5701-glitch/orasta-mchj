import { useState, useEffect } from 'react';
import { useWork } from '../context/WorkContext';
import { useNavigate } from 'react-router-dom';
import { Download, AlertTriangle } from 'lucide-react';
import { StorageService } from '../utils/storage';

export default function Login() {
    const [mode, setMode] = useState('login'); // 'login' | 'register'
    const [step, setStep] = useState(1); // 1 = input phone, 2 = verify code
    const [pin, setPin] = useState('');

    // Register State
    const [regName, setRegName] = useState('');
    const [regPhone, setRegPhone] = useState('+998');
    const [smsCode, setSmsCode] = useState(''); // The code user types
    const [sentCode, setSentCode] = useState(null); // The correct code
    const [loading, setLoading] = useState(false);
    const [isDbReady, setIsDbReady] = useState(StorageService.isReady());
    const [isSlowConnection, setIsSlowConnection] = useState(false);
    const [syncStatus, setSyncStatus] = useState(StorageService.getSyncStatus());

    const { login } = useWork();
    const navigate = useNavigate();

    // Wait for Firebase Sync
    useEffect(() => {
        const updateStatus = () => {
            setIsDbReady(StorageService.isReady());
            setSyncStatus(StorageService.getSyncStatus());
        };

        window.addEventListener('db_sync', updateStatus);

        if (StorageService.isReady()) {
            updateStatus();
        }

        // 1. Listen for Ready
        StorageService.onReady(() => {
            updateStatus();
        });

        // 2. Slow connection detection
        const timer = setTimeout(() => {
            if (!StorageService.isReady()) {
                setIsSlowConnection(true);
            }
        }, 3500);

        return () => {
            window.removeEventListener('db_sync', updateStatus);
            clearTimeout(timer);
        };
    }, []);

    const handleLogin = (e) => {
        e.preventDefault();
        if (login(pin)) {
            const user = JSON.parse(localStorage.getItem('v3_user'));
            if (user?.role === 'admin') navigate('/admin');
            else navigate('/driver');
        } else {
            alert('Kod xato!');
        }
    };

    const handleSendSms = async (e) => {
        e.preventDefault();
        if (regName.length < 3 || regPhone.length < 9) {
            alert("Ma'lumotlarni to'liq kiriting!");
            return;
        }

        setLoading(true);
        const code = Math.floor(1000 + Math.random() * 9000).toString();

        try {
            const { SmsService } = await import('../utils/sms');
            const result = await SmsService.sendCode(regPhone, code);

            if (result.success) {
                setSentCode(code);
                setStep(2);
                // ALWAYS show code in alert for now as per user request (mock mode)
                alert(`Tasdiqlash kodi: ${code}\n(Hozircha test rejimida ekranda ko'rsatiladi)`);
            } else {
                // If real SMS fails, we still allow testing with mock mode
                setSentCode(code);
                setStep(2);
                alert(`Eskiz.uz ulanmagan. TEST rejimi faollashdi.\nTasdiqlash kodi: ${code}`);
            }
        } catch (err) {
            console.error(err);
            alert("Tizimda xatolik yuz berdi.");
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyFilter = (e) => {
        e.preventDefault();
        if (smsCode === sentCode) {
            // Success
            import('../utils/storage').then(m => {
                const newUser = m.StorageService.registerUser({ name: regName, phone: regPhone });
                // Auto login
                login(newUser.pin); // Note: registerUser sets PIN to last 4 digits of phone
                alert(`Muvaffaqiyatli! Sizning PIN kodingiz: ${newUser.pin} (Telefoningiz oxirgi 4 raqami)`);
                navigate('/driver');
            });
        } else {
            alert("Kod noto'g'ri!");
        }
    };

    return (
        <div className="mobile-container" style={{ justifyContent: 'center', background: '#F8FAFC' }}>
            <div className="card text-center" style={{ padding: '2rem' }}>
                <h1 className="text-primary font-bold" style={{ fontSize: '2rem', marginBottom: '1rem' }}>Orasta Avto MCHJ</h1>

                {mode === 'login' ? (
                    <>
                        <p className="text-light" style={{ marginBottom: '2rem' }}>Tizimga kirish</p>
                        <form onSubmit={handleLogin} className="flex-col">
                            <input
                                type="tel"
                                placeholder="PIN kodni kiriting"
                                value={pin}
                                onChange={(e) => setPin(e.target.value)}
                                className="input"
                                style={{ textAlign: 'center', fontSize: '1.2rem', marginBottom: '1rem' }}
                            />
                            <button type="submit" className="btn btn-primary" disabled={!isDbReady}>
                                {isDbReady ? 'Kirish' : 'Bog\'lanmoqda...'}
                            </button>
                        </form>
                        <div style={{ marginTop: '1rem' }}>
                            <button
                                onClick={() => setMode('register')}
                                className="text-primary text-sm"
                                style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: isDbReady ? 1 : 0.5 }}
                                disabled={!isDbReady}
                            >
                                Ro'yxatdan o'tish
                            </button>
                        </div>
                    </>
                ) : (
                    <>
                        <p className="text-light" style={{ marginBottom: '2rem' }}>Ro'yxatdan o'tish</p>

                        {step === 1 ? (
                            <form onSubmit={handleSendSms} className="flex-col" style={{ gap: '0.5rem' }}>
                                <input
                                    type="text"
                                    placeholder="Ism Familiya"
                                    value={regName}
                                    onChange={(e) => setRegName(e.target.value)}
                                    className="input"
                                />
                                <input
                                    type="tel"
                                    placeholder="+998 90 123 45 67"
                                    value={regPhone}
                                    onChange={(e) => setRegPhone(e.target.value)}
                                    className="input"
                                />
                                <button type="submit" className="btn btn-primary" disabled={loading || !isDbReady}>
                                    {loading ? 'Kutilmoqda...' : (isDbReady ? 'Kod olish (SMS)' : 'Ma\'lumotlar yuklanmoqda...')}
                                </button>
                                {isSlowConnection && !isDbReady && (
                                    <p className="text-xs text-red-500 mt-2 flex items-center justify-center gap-1">
                                        <AlertTriangle size={12} /> Internet juda sekin, kutilmoqda...
                                    </p>
                                )}
                                <p className="text-center text-[10px] text-light mt-4 uppercase tracking-widest opacity-50">
                                    Status: {syncStatus}
                                </p>
                            </form>
                        ) : (
                            <form onSubmit={handleVerifyFilter} className="flex-col" style={{ gap: '1rem' }}>
                                <p className="text-sm">Telefoningizga kod yuborildi: <br /> <b>{regPhone}</b></p>
                                <input
                                    type="number"
                                    placeholder="----"
                                    value={smsCode}
                                    onChange={(e) => setSmsCode(e.target.value)}
                                    className="input"
                                    style={{ textAlign: 'center', letterSpacing: '5px', fontSize: '1.5rem' }}
                                />
                                <button type="submit" className="btn btn-primary" disabled={loading}>
                                    {loading ? 'Yuborilmoqda...' : 'Tasdiqlash'}
                                </button>
                            </form>
                        )}

                        <div style={{ marginTop: '1rem' }}>
                            <button onClick={() => { setMode('login'); setStep(1); }} className="text-light text-sm" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                                Bekor qilish (Kirish)
                            </button>
                        </div>
                    </>
                )}

                {/* V4 Legal Consent Footer */}
                <div style={{ marginTop: '2rem', fontSize: '0.7rem', color: '#666', textAlign: 'center', borderTop: '1px solid #eee', paddingTop: '1rem' }}>
                    <p>🔐 <strong>Xavfsizlik & Monitoring</strong></p>
                    <p>Ushbu ilovadan foydalanish orqali siz <a href="#" onClick={(e) => { e.preventDefault(); import('../utils/storage').then(m => alert(m.StorageService.getSettings().public_contract)); }} style={{ color: '#3B82F6' }}>Shartnoma</a> shartlariga rozilik bildirasiz.</p>
                    <div style={{ marginTop: '2rem', padding: '1rem', borderTop: '1px solid #eee' }}>
                        <p className="text-light text-xs" style={{ marginBottom: '0.5rem' }}>© 2026 Orasta Avto MCHJ. Barcha huquqlar himoyalangan.</p>
                        <p className="text-light text-xs" style={{ opacity: 0.5, fontSize: '0.6rem' }}>Version: 4.1.0 (Firebase Sync Active)</p>
                        <button
                            id="install-login-btn"
                            className="text-primary text-xs flex items-center gap-1"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', margin: '0.5rem auto', display: 'none' }}
                        >
                            <Download size={14} /> Ilovani yuklab olish
                        </button>
                    </div>

                    {/* Script for PWA installation prompt */}
                    <script>{`
                        let loginInstallPrompt = null;
                        window.addEventListener('beforeinstallprompt', (e) => {
                            e.preventDefault();
                            loginInstallPrompt = e;
                            const btn = document.getElementById('install-login-btn');
                            if (btn) btn.style.display = 'flex';
                        });

                        document.getElementById('install-login-btn')?.addEventListener('click', async () => {
                            if (loginInstallPrompt) {
                                loginInstallPrompt.prompt();
                                const { outcome } = await loginInstallPrompt.userChoice;
                                if (outcome === 'accepted') {
                                    document.getElementById('install-login-btn').style.display = 'none';
                                }
                                loginInstallPrompt = null;
                            }
                        });
                    `}</script>
                </div>
            </div>
        </div>
    );
}
