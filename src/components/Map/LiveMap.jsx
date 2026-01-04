import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';

// Fix default icon issue
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

// Custom Colored Icons
const createIcon = (color) => {
    return new L.Icon({
        iconUrl: icon,
        shadowUrl: iconShadow,
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41],
        className: `marker-${color}` // We will use CSS filters or just rely on standard for now, 
        // actually Leaflet standard icon is blue. To color it, best way is 'hue-rotate' in CSS or SVG.
        // Let's use a simple trick: className with CSS filter.
    });
};

const DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

// Map auto-center component
function MapUpdater({ center }) {
    const map = useMap();
    useEffect(() => {
        if (center) {
            map.setView(center, map.getZoom(), { animate: true });
        }
    }, [center, map]);
    return null;
}

export default function LiveMap({ center, markers = [], route = [] }) {
    const defaultCenter = [41.311081, 69.240562]; // Tashkent

    // Helper to get color filter
    const getIcon = (status) => {
        const color = getColorCode(status);

        // Truck SVG Icon
        // We use DivIcon to render an SVG
        const isMoving = status === 'working';
        const animation = isMoving ? `
            @keyframes bounce-move {
                0%, 100% { transform: translateY(0) scale(1.5); }
                50% { transform: translateY(-3px) scale(1.5); }
            }
        ` : '';

        const truckSvg = `
            <style>${animation}</style>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" 
                 style="filter: drop-shadow(1px 2px 2px rgba(0,0,0,0.5)); transform: scale(1.5); ${isMoving ? 'animation: bounce-move 1s infinite;' : ''}">
                <path d="M10 17h4V5H2v12h3m10 0h4v-3.586a1 1 0 00-.293-.707l-3-3A1 1 0 0019.293 10H15M8 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
        `;

        return new L.DivIcon({
            className: 'custom-truck-icon',
            html: `<div style="display: flex; justify-content: center; align-items: center; width: 40px; height: 40px;">
                     ${truckSvg}
                   </div>`,
            iconSize: [40, 40],
            iconAnchor: [20, 20],
            popupAnchor: [0, -20]
        });
    };

    const getColorCode = (status) => {
        switch (status) {
            case 'working': return '#10B981'; // Green
            case 'loading': return '#3B82F6'; // Blue
            case 'paused': return '#F59E0B'; // Orange
            case 'paused_idle': return '#EF4444'; // Red
            case 'offline': return '#374151'; // Gray
            case 'arrived': return '#6366F1'; // Indigo
            default: return '#9CA3AF';
        }
    };

    return (
        <MapContainer
            center={center || defaultCenter}
            zoom={13}
            style={{ height: '100%', width: '100%', borderRadius: '12px' }}
        >
            <TileLayer
                url="https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
                attribution='&copy; Google Maps'
            />

            {markers.map((m, idx) => (
                <Marker key={idx} position={m.position} icon={getIcon(m.status)}>
                    <Popup maxWidth={300}>
                        <div style={{ textAlign: 'center' }}>
                            <h3 style={{ margin: 0, fontWeight: 'bold' }}>{m.name}</h3>
                            <div style={{ fontSize: '0.8rem', color: '#666' }}>{m.role}</div>
                            <hr style={{ margin: '5px 0', opacity: 0.3 }} />
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', textAlign: 'left', fontSize: '0.8rem' }}>
                                <span>Holat:</span> <b style={{ color: getColorCode(m.status) }}>{m.status.toUpperCase()}</b>
                                <span>Tezlik:</span> <b>{m.speed ? (m.speed * 3.6).toFixed(1) : 0} km/h</b>
                                <span>Vaqt:</span> <b>{m.sessionTime || '0h'}</b>
                                <span>Signal:</span> <b>{m.lastSeen || 'N/A'}</b>
                            </div>
                        </div>
                    </Popup>
                </Marker>
            ))}

            {route.length > 0 && <Polyline positions={route} pathOptions={{ color: 'blue', weight: 4 }} />}

            <MapUpdater center={center} />
        </MapContainer>
    );
}
