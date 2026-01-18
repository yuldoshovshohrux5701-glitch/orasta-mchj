import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import DriverDashboard from './pages/DriverDashboard';
import AdminDashboard from './pages/AdminDashboard';
import { WorkProvider } from './context/WorkContext';
import { ThemeProvider } from './context/ThemeContext';
import PWAInstall from './components/PWAInstall';
import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '2rem', color: 'red', textAlign: 'center' }}>
          <h1>Xatolik yuz berdi!</h1>
          <p>{this.state.error && this.state.error.toString()}</p>
          <button onClick={() => window.location.reload()} className="btn" style={{ marginTop: '1rem', background: '#eee' }}>
            Qayta yuklash
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <WorkProvider>
          <Router>
            <PWAInstall />
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/driver" element={<DriverDashboard />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/" element={<Navigate to="/login" replace />} />
            </Routes>
          </Router>
        </WorkProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
