import { useState, useEffect } from 'react';
import { useWork } from '../context/WorkContext';
import { useTheme } from '../context/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { LogIn, Loader, Sun, Moon, Zap } from 'lucide-react';
import { StorageService } from '../utils/storage';

export default function Login() {
    const [pin, setPin] = useState('');
    const [isDbReady, setIsDbReady] = useState(StorageService.isReady());
    const [isSlowConnection, setIsSlowConnection] = useState(false);
    const [syncStatus, setSyncStatus] = useState(StorageService.getSyncStatus());

    const { login } = useWork();
    const { themeMode, setThemeMode } = useTheme();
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

    const [currentBgIndex, setCurrentBgIndex] = useState(0);
    const backgrounds = ['/bg-1.jpg', '/bg-2.jpg', '/bg-3.png', '/bg-4.png', '/bg-5.png'];

    // Rotate background every 5 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            setCurrentBgIndex((prev) => (prev + 1) % backgrounds.length);
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="mobile-container" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            position: 'relative',
            overflow: 'hidden'
        }}>
            {/* Rotating Background Images */}
            {backgrounds.map((bg, index) => (
                <div key={bg} style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    backgroundImage: `url(${bg})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    opacity: currentBgIndex === index ? 1 : 0,
                    transition: 'opacity 1.5s ease-in-out',
                    zIndex: 0
                }} />
            ))}

            {/* Theme Toggle Buttons - Top Right */}
            <div style={{
                position: 'absolute',
                top: '1.5rem',
                right: '1.5rem',
                display: 'flex',
                gap: '0.5rem',
                zIndex: 10
            }}>
                <button
                    onClick={() => setThemeMode('auto')}
                    className="btn btn-outline"
                    title="Avto rejim"
                    style={{
                        background: themeMode === 'auto' ? 'var(--accent-primary)' : 'rgba(255, 255, 255, 0.1)',
                        color: themeMode === 'auto' ? '#fff' : 'var(--text-secondary)',
                        borderColor: themeMode === 'auto' ? 'var(--accent-primary)' : 'rgba(255, 255, 255, 0.2)',
                        padding: '0.5rem 0.75rem',
                        minWidth: 'auto',
                        backdropFilter: 'blur(10px)'
                    }}
                >
                    <Zap size={16} />
                </button>
                <button
                    onClick={() => setThemeMode('light')}
                    className="btn btn-outline"
                    title="Yorqin rejim"
                    style={{
                        background: themeMode === 'light' ? 'var(--accent-warning)' : 'rgba(255, 255, 255, 0.1)',
                        color: themeMode === 'light' ? '#fff' : 'var(--text-secondary)',
                        borderColor: themeMode === 'light' ? 'var(--accent-warning)' : 'rgba(255, 255, 255, 0.2)',
                        padding: '0.5rem 0.75rem',
                        minWidth: 'auto',
                        backdropFilter: 'blur(10px)'
                    }}
                >
                    <Sun size={16} />
                </button>
                <button
                    onClick={() => setThemeMode('dark')}
                    className="btn btn-outline"
                    title="Qorong'i rejim"
                    style={{
                        background: themeMode === 'dark' ? 'var(--accent-secondary)' : 'rgba(255, 255, 255, 0.1)',
                        color: themeMode === 'dark' ? '#fff' : 'var(--text-secondary)',
                        borderColor: themeMode === 'dark' ? 'var(--accent-secondary)' : 'rgba(255, 255, 255, 0.2)',
                        padding: '0.5rem 0.75rem',
                        minWidth: 'auto',
                        backdropFilter: 'blur(10px)'
                    }}
                >
                    <Moon size={16} />
                </button>
            </div>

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
