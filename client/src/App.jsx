import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Radio, PlusCircle, LogOut, UserCheck, LocateFixed, WifiOff, RefreshCw } from 'lucide-react';
import api from './api/axios';
import FloodMap from './components/FloodMap';
import ReportModal from './components/ReportModal';
import IncidentSidebar from './components/IncidentSidebar';
import { flushIncidentQueue, getQueuedIncidents } from './utils/offlineQueue';

const socket = io('http://localhost:5000');

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('nordex_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [hazardZones, setHazardZones] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [selectedCoords, setSelectedCoords] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const refreshQueuedCount = useCallback(async () => {
    try {
      const items = await getQueuedIncidents();
      setQueuedCount(items.length);
    } catch (err) {
      console.error('Error reading offline queue:', err);
    }
  }, []);

  const syncOfflineReports = useCallback(async () => {
    if (!navigator.onLine) {
      await refreshQueuedCount();
      return;
    }
    setSyncingQueue(true);
    try {
      const { synced, remaining } = await flushIncidentQueue(async (formData) => {
        const { data } = await api.post('/incidents', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        if (data?.incident) {
          setIncidents((prev) =>
            prev.some((i) => i._id === data.incident._id) ? prev : [data.incident, ...prev]
          );
        }
      });
      setQueuedCount(remaining);
      if (synced > 0) {
        const res = await api.get('/incidents');
        setIncidents(res.data);
      }
    } catch (err) {
      console.error('Offline queue sync error:', err);
    } finally {
      setSyncingQueue(false);
    }
  }, [refreshQueuedCount]);

  useEffect(() => {
    let active = true;

    const fetchInitialData = async () => {
      try {
        const [zonesRes, incRes] = await Promise.all([
          api.get('/incidents/hazard-zones'),
          api.get('/incidents'),
        ]);
        if (!active) return;
        setHazardZones(zonesRes.data);
        setIncidents(incRes.data);
      } catch (err) {
        console.error('Error loading geospatial data:', err);
      }
    };

    const initOfflineQueue = async () => {
      try {
        const items = await getQueuedIncidents();
        if (!active) return;
        setQueuedCount(items.length);
        if (navigator.onLine && items.length > 0) {
          await syncOfflineReports();
        }
      } catch (err) {
        console.error('Error initializing offline queue:', err);
      }
    };

    fetchInitialData();
    initOfflineQueue();

    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineReports();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    socket.on('incident:new', (newIncident) => {
      setIncidents((prev) =>
        prev.some((i) => i._id === newIncident._id) ? prev : [newIncident, ...prev]
      );
    });

    socket.on('incident:updated', (updatedIncident) => {
      setIncidents((prev) =>
        prev.map((i) => (i._id === updatedIncident._id ? updatedIncident : i))
      );
    });

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.off('incident:new');
      socket.off('incident:updated');
    };
  }, [syncOfflineReports]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          flyTo: true,
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        alert(`Unable to retrieve GPS location: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const quickLogin = async (email) => {
    try {
      const { data } = await api.post('/auth/login', { email, password: 'password123' });
      localStorage.setItem('nordex_token', data.token);
      localStorage.setItem('nordex_user', JSON.stringify(data));
      setUser(data);
    } catch (err) {
      alert(err.response?.data?.message || 'Login failed');
    }
  };

  const logout = () => {
    localStorage.removeItem('nordex_token');
    localStorage.removeItem('nordex_user');
    setUser(null);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Navbar */}
      <header className="h-14 bg-slate-900 border-b border-slate-800 px-5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <Radio className="w-6 h-6 text-sky-400 animate-pulse" />
          <span className="font-extrabold tracking-wide text-lg">NORDEX</span>
          <span className="text-xs text-slate-400 hidden sm:inline">
            | Assam Disaster & Flood Coordination Grid
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {!isOnline && (
            <div className="flex items-center gap-1.5 bg-amber-950/80 border border-amber-700 text-amber-300 text-xs font-semibold px-2.5 py-1.5 rounded-lg">
              <WifiOff className="w-3.5 h-3.5" />
              Offline Mode
            </div>
          )}

          {queuedCount > 0 && (
            <button
              onClick={syncOfflineReports}
              disabled={!isOnline || syncingQueue}
              className="flex items-center gap-1.5 bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-60 border border-amber-500/50 text-amber-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition"
              title="Pending reports saved in IndexedDB"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
              {syncingQueue ? 'Syncing...' : `Queued (${queuedCount})`}
            </button>
          )}

          {user ? (
            <>
              <button
                onClick={handleUseMyLocation}
                disabled={locating}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold px-3 py-2 rounded-lg transition"
              >
                <LocateFixed className="w-4 h-4" />
                {locating ? 'Locating...' : 'Use My GPS'}
              </button>

              <button
                onClick={() => {
                  if (!selectedCoords) {
                    alert('Click anywhere on the map or click "Use My GPS" first!');
                    return;
                  }
                  setShowModal(true);
                }}
                className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-xs font-semibold px-3 py-2 rounded-lg transition"
              >
                <PlusCircle className="w-4 h-4" />
                Report Incident
              </button>

              <div className="flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded-lg text-xs">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{user.name}</span>
                <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-sky-300">
                  {user.role}
                </span>
              </div>

              <button
                onClick={logout}
                title="Logout"
                className="p-2 text-slate-400 hover:text-red-400 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Quick Demo Login:</span>
              <button
                onClick={() => quickLogin('citizen@nordex.in')}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg font-medium"
              >
                Citizen Account
              </button>
              <button
                onClick={() => quickLogin('ngo@nordex.in')}
                className="bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 rounded-lg font-medium"
              >
                ASDMA NGO Command
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Split Workspace: Interactive Map + Real-Time Sidebar */}
      <main className="flex-1 flex overflow-hidden">
        <div className="flex-1 relative">
          <FloodMap
            hazardZones={hazardZones}
            incidents={incidents}
            selectedCoords={selectedCoords}
            onSelectLocation={setSelectedCoords}
          />
          <div className="absolute bottom-4 left-4 z-20 bg-slate-900/90 backdrop-blur border border-slate-700 px-3.5 py-2 rounded-lg text-xs text-slate-300 shadow-lg">
            Click anywhere on the map (or click <strong>Use My GPS</strong>) to drop a pin, then click <strong>Report Incident</strong>.
          </div>
        </div>

        <IncidentSidebar
          incidents={incidents}
          user={user}
          onDispatched={(updated) =>
            setIncidents((prev) => prev.map((i) => (i._id === updated._id ? updated : i)))
          }
        />
      </main>

      {showModal && (
        <ReportModal
          coords={selectedCoords}
          onClose={() => setShowModal(false)}
          onCreated={(data) => {
            setSelectedCoords(null);
            refreshQueuedCount();
            if (data?.queuedOffline) {
              alert('No network detected. Report & photo saved offline and will auto-sync when online.');
            }
          }}
        />
      )}
    </div>
  );
}