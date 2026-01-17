import { useState, useEffect } from 'react';
import { useWork } from '../context/WorkContext';
import { useNavigate } from 'react-router-dom';
import { LogIn, Loader } from 'lucide-react';
import { StorageService } from '../utils/storage';

export default function Login() {
    const [pin, setPin] = useState('');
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

    return (
        <div className="mobile-container" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            position: 'relative',
            overflow: 'hidden'
        }}>
            {/* Animated Background Blobs */}
            <div style={{
                position: 'absolute',
                top: '-50%',
                left: '-50%',
                width: '200%',
                height: '200%',
                background: 'radial-gradient(circle at 30% 50%, rgba(99, 102, 241, 0.15) 0%, transparent 50%)',
                animation: 'float 20s ease-in-out infinite',
                pointerEvents: 'none'
            }} />
            <div style={{
                position: 'absolute',
                bottom: '-50%',
                right: '-50%',
                width: '200%',
                height: '200%',
                background: 'radial-gradient(circle at 70% 50%, rgba(139, 92, 246, 0.15) 0%, transparent 50%)',
                animation: 'float 15s ease-in-out infinite reverse',
                pointerEvents: 'none'
            }} />

            {/* Login Card */}
            <div className="card fade-in" style={{
                maxWidth: '420px',
                width: '100%',
                padding: '3rem 2.5rem',
                position: 'relative',
                zIndex: 1
            }}>
                {/* Logo/Brand */}
                <div style={{
                    textAlign: 'center',
                    marginBottom: '2.5rem'
                }}>
                    <div style={{
                        width: '80px',
                        height: '80px',
                        margin: '0 auto 1.5rem',
                        background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                        borderRadius: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 8px 24px rgba(99, 102, 241, 0.4)',
                        animation: 'pulse 2s ease-in-out infinite'
                    }}>
                        <LogIn size={40} color="#fff" />
                    </div>

                    <h1 style={{
                        fontSize: '2rem',
                        fontWeight: '800',
                        background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        marginBottom: '0.5rem'
                    }}>
                        Orasta Avto
                    </h1>
                    <p style={{
                        color: 'var(--text-secondary)',
                        fontSize: '0.95rem'
                    }}>
                        Tizimga kirish
                    </p>
                </div>

                {/* Login Form */}
                <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div>
                        <label style={{
                            display: 'block',
                            marginBottom: '0.5rem',
                            fontSize: '0.875rem',
                            fontWeight: '500',
                            color: 'var(--text-secondary)'
                        }}>
                            PIN Kod
                        </label>
                        <input
                            type="tel"
                            placeholder="••••"
                            value={pin}
                            onChange={(e) => setPin(e.target.value)}
                            className="input"
                            style={{
                                textAlign: 'center',
                                fontSize: '1.5rem',
                                letterSpacing: '0.5rem',
                                fontWeight: '600'
                            }}
                            autoFocus
                            maxLength={4}
                        />
                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary glow"
                        disabled={!isDbReady}
                        style={{
                            padding: '1rem',
                            fontSize: '1rem'
                        }}
                    >
                        {isDbReady ? (
                            <>
                                <LogIn size={20} />
                                Kirish
                            </>
                        ) : (
                            <>
                                <Loader size={20} className="animate-spin" />
                                Bog'lanmoqda...
                            </>
                        )}
                    </button>
                </form>

                {/* Connection Status */}
                {isSlowConnection && !isDbReady && (
                    <div style={{
                        marginTop: '1.5rem',
                        padding: '1rem',
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        borderRadius: '12px',
                        textAlign: 'center',
                        fontSize: '0.875rem',
                        color: 'var(--accent-warning)'
                    }}>
                        ⚠️ Internet sekin. Kuting...
                    </div>
                )}

                {/* Legal Footer */}
                <div style={{
                    marginTop: '2.5rem',
                    paddingTop: '1.5rem',
                    borderTop: '1px solid var(--glass-border)',
                    textAlign: 'center'
                }}>
                    <p style={{
                        fontSize: '0.75rem',
                        color: 'var(--text-muted)',
                        lineHeight: '1.6'
                    }}>
                        🔐 <strong style={{ color: 'var(--text-secondary)' }}>Xavfsizlik & Monitoring</strong><br />
                        Tizimga kirishda sizning barcha harakatlaringiz qayd etiladi va monitoring qilinadi.
                        <br /><br />
                        Davom etish orqali siz <strong>Kompaniya shartlari</strong>ga rozilik bildirasiz.
                    </p>
                </div>
            </div>

            <style>{`
                @keyframes float {
                    0%, 100% { transform: translate(0, 0) rotate(0deg); }
                    33% { transform: translate(30px, -30px) rotate(120deg); }
                    66% { transform: translate(-20px, 20px) rotate(240deg); }
                }
                
                @keyframes pulse {
                    0%, 100% { transform: scale(1); }
                    50% { transform: scale(1.05); }
                }
                
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
                
                .animate-spin {
                    animation: spin 1s linear infinite;
                }
            `}</style>
        </div>
    );
}
