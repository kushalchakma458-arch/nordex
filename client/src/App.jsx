import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Radio,
  PlusCircle,
  LogOut,
  UserCheck,
  LocateFixed,
  WifiOff,
  RefreshCw,
  Users,
  Clock,
  Activity,
  Package,
  Map as MapIcon,
  ListFilter,
  Download,
  CloudRain,
  Languages,
} from 'lucide-react';
import api from './api/axios';
import FloodMap from './components/FloodMap';
import ReportModal from './components/ReportModal';
import IncidentSidebar from './components/IncidentSidebar';
import { flushIncidentQueue, getQueuedIncidents } from './utils/offlineQueue';
import { downloadSitRepCSV } from './utils/exportSitRep';

const socket = io();

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('nordex_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [hazardZones, setHazardZones] = useState([]);
  const [reliefCenters, setReliefCenters] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [selectedCoords, setSelectedCoords] = useState(null);
  const [focusedIncident, setFocusedIncident] = useState(null);
  const [activeDispatchRoute, setActiveDispatchRoute] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [mobileTab, setMobileTab] = useState('map'); // 'map' | 'feed'
  const [lang, setLang] = useState('en'); // 'en' | 'as'
  const [weather, setWeather] = useState(null);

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
        const [zonesRes, incRes, centersRes] = await Promise.all([
          api.get('/incidents/hazard-zones'),
          api.get('/incidents'),
          api.get('/incidents/relief-centers'),
        ]);
        if (!active) return;
        setHazardZones(zonesRes.data);
        setIncidents(incRes.data);
        setReliefCenters(centersRes.data);
      } catch (err) {
        console.error('Error loading geospatial data:', err);
      }
    };

    const fetchGuwahatiWeather = async () => {
      try {
        const res = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=26.185&longitude=91.75&current=temperature_2m,precipitation,rain'
        );
        const data = await res.json();
        if (active && data?.current) {
          setWeather(data.current);
        }
      } catch {
        // Ignore weather fetch failure when offline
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
    fetchGuwahatiWeather();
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

    socket.on('incident:deleted', ({ id }) => {
      setIncidents((prev) => prev.filter((i) => i._id !== id));
      setFocusedIncident((prev) => (prev?._id === id ? null : prev));
      setActiveDispatchRoute((prev) => (prev?.incidentId === id ? null : prev));
    });

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.off('incident:new');
      socket.off('incident:updated');
      socket.off('incident:deleted');
    };
  }, [syncOfflineReports]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setSelectedCoords({ lat: 26.185, lng: 91.75, flyTo: true });
      setMobileTab('map');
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
        setMobileTab('map');
        setLocating(false);
      },
      () => {
        setLocating(false);
        setSelectedCoords({ lat: 26.185, lng: 91.75, flyTo: true });
        setMobileTab('map');
        alert(
          'Browser blocked automatic GPS—dropped a pin in Guwahati. Tap anywhere on the map to adjust.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleOpenReportModal = () => {
    if (!selectedCoords) {
      alert('Tap anywhere on the map or tap "Use My GPS" first!');
      setMobileTab('map');
      return;
    }
    setShowModal(true);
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

  const verifiedIncidents = incidents.filter((i) => i.status !== 'rejected');
  const resolvedIncidents = verifiedIncidents.filter((i) => i.status === 'resolved');
  const onTimeResolved = resolvedIncidents.filter((i) => i.onTimeFulfillment === true);
  const awaitingCount = verifiedIncidents.filter((i) => i.status === 'verified').length;
  const activeOpsCount = verifiedIncidents.filter(
    (i) => i.status === 'dispatched' || i.status === 'delivered'
  ).length;

  const totalAffectedVerified = verifiedIncidents.reduce(
    (sum, i) => sum + (Number(i.estimatedAffectedCount) || 10),
    0
  );
  const peopleServedOnTime = onTimeResolved.reduce(
    (sum, i) => sum + (Number(i.actualPeopleServed ?? i.estimatedAffectedCount) || 10),
    0
  );
  const coveragePct =
    totalAffectedVerified > 0
      ? Math.round((peopleServedOnTime / totalAffectedVerified) * 100)
      : 0;
  const onTimeRate =
    resolvedIncidents.length > 0
      ? Math.round((onTimeResolved.length / resolvedIncidents.length) * 100)
      : 0;

  const needCounts = {};
  for (const inc of verifiedIncidents) {
    for (const need of inc.requestedNeeds || []) {
      needCounts[need] = (needCounts[need] || 0) + 1;
    }
  }
  const topNeeds = Object.entries(needCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-950 text-slate-100 overflow-x-hidden pt-14 sm:pt-16 pb-20 md:pb-0">
      {/* Fixed Top Navbar */}
      <header className="fixed top-0 inset-x-0 z-[1200] bg-slate-900/95 backdrop-blur border-b border-slate-800 px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <Radio className="w-4 h-4 text-sky-400 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-extrabold tracking-wider text-sm sm:text-base text-white">
                NORDEX
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-widest px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 shrink-0">
                Live
              </span>
              {weather && (
                <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-sky-950/90 text-sky-300 border border-sky-800/80">
                  <CloudRain className="w-3 h-3 text-sky-400" />
                  Guwahati {weather.temperature_2m}°C · {weather.precipitation}mm rain
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              Assam Disaster &amp; Flood Relief Coordination
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* English / Assamese Toggle */}
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'as' : 'en'))}
            title="Switch reporting language (English / অসমীয়া)"
            className="flex items-center gap-1 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold px-2 py-1.5 rounded-lg transition"
          >
            <Languages className="w-3.5 h-3.5 text-sky-400" />
            <span>{lang === 'en' ? 'EN' : 'অসমীয়া'}</span>
          </button>

          {/* SitRep CSV Export */}
          <button
            type="button"
            onClick={() => downloadSitRepCSV(verifiedIncidents)}
            title="Download Situation Report (CSV)"
            className="hidden sm:flex items-center gap-1 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>SitRep</span>
          </button>

          {!isOnline && (
            <div className="flex items-center gap-1 bg-amber-950/90 border border-amber-700 text-amber-300 text-[11px] font-semibold px-2 py-1.5 rounded-lg">
              <WifiOff className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Offline</span>
            </div>
          )}

          {queuedCount > 0 && (
            <button
              onClick={syncOfflineReports}
              disabled={!isOnline || syncingQueue}
              className="flex items-center gap-1 bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-60 border border-amber-500/50 text-amber-200 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition"
              title="Pending reports saved in IndexedDB"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
              <span>{syncingQueue ? 'Sync' : `Queue (${queuedCount})`}</span>
            </button>
          )}

          {user ? (
            <>
              <button
                onClick={handleUseMyLocation}
                disabled={locating}
                className="hidden md:flex items-center gap-1.5 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-semibold px-3 py-2 rounded-lg transition"
              >
                <LocateFixed className="w-4 h-4" />
                {locating ? 'Locating...' : 'Use My GPS'}
              </button>

              <button
                onClick={handleOpenReportModal}
                className="hidden md:flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 shadow-lg shadow-sky-950/60 text-xs font-semibold px-3.5 py-2 rounded-lg transition"
              >
                <PlusCircle className="w-4 h-4" />
                Report Incident
              </button>

              <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700/80 px-2.5 py-1.5 rounded-lg text-xs">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="font-medium max-w-[90px] sm:max-w-none truncate">
                  {user.name}
                </span>
                <span className="uppercase text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-700 text-sky-300">
                  {user.role}
                </span>
              </div>

              <button
                onClick={logout}
                title="Logout"
                className="p-2 rounded-lg bg-slate-800/60 hover:bg-red-950/60 border border-slate-700/60 text-slate-400 hover:text-red-400 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="hidden md:flex items-center gap-2 text-xs">
              <span className="text-slate-400">Quick Demo Login:</span>
              <button
                onClick={() => quickLogin('citizen@nordex.in')}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg font-medium transition"
              >
                Citizen Account
              </button>
              <button
                onClick={() => quickLogin('ngo@nordex.in')}
                className="bg-emerald-700 hover:bg-emerald-600 shadow-md shadow-emerald-950/60 px-3 py-1.5 rounded-lg font-medium transition"
              >
                ASDMA NGO Command
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Responsive 2x2 (Mobile) / 4-Column (Desktop) KPI Strip */}
      <section className="bg-slate-950 border-b border-slate-800/90 px-3.5 sm:px-6 py-3 sm:py-4 grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-semibold truncate">
              <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Served On Time</span>
            </div>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-base sm:text-xl font-extrabold text-emerald-400">
                {peopleServedOnTime}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-500">
                / {totalAffectedVerified}
              </span>
            </div>
          </div>
          <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-300 font-bold text-[11px] sm:text-xs shrink-0">
            {coveragePct}%
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-semibold truncate">
              <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">SLA Rate</span>
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-sky-300 shrink-0">
              {resolvedIncidents.length > 0
                ? `${onTimeRate}% (${onTimeResolved.length}/${resolvedIncidents.length})`
                : '0%'}
            </span>
          </div>
          <div className="w-full h-1.5 sm:h-2 bg-slate-800 rounded-full overflow-hidden mt-2.5">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full transition-all duration-500"
              style={{ width: `${onTimeRate}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-semibold truncate">
              <Activity className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Pipeline</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2.5 mt-1 text-[11px] sm:text-xs font-semibold">
              <span className="text-amber-300">{awaitingCount} Open</span>
              <span className="text-slate-600">•</span>
              <span className="text-emerald-300">{activeOpsCount} Active</span>
            </div>
          </div>
          <span className="text-[10px] sm:text-xs font-bold px-2 py-1 rounded-lg bg-sky-500/10 text-sky-300 border border-sky-500/20 shrink-0">
            {verifiedIncidents.length}
          </span>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-1 truncate">
            <Package className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">Top Needs</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {topNeeds.length > 0 ? (
              topNeeds.slice(0, 2).map(([need, count]) => (
                <span
                  key={need}
                  className="bg-slate-800/90 border border-slate-700/80 text-slate-200 px-1.5 py-0.5 rounded text-[10px] font-medium truncate max-w-full"
                >
                  {need} · {count}
                </span>
              ))
            ) : (
              <span className="text-slate-500 text-[11px]">Water, Rations, Kits</span>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Map / Feed View Switcher */}
      <div className="lg:hidden px-3.5 pt-3">
        <div className="grid grid-cols-2 gap-1.5 bg-slate-900 border border-slate-800 p-1 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition ${mobileTab === 'map'
              ? 'bg-sky-600 text-white shadow'
              : 'text-slate-400 hover:text-slate-200'
              }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Flood Map
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('feed')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition ${mobileTab === 'feed'
              ? 'bg-sky-600 text-white shadow'
              : 'text-slate-400 hover:text-slate-200'
              }`}
          >
            <ListFilter className="w-3.5 h-3.5" />
            Incident Feed ({verifiedIncidents.length})
          </button>
        </div>
      </div>

      {/* Main Workspace: Responsive Map + Feed */}
      <main className="p-3.5 sm:p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        <div
          className={`${mobileTab === 'map' ? 'block' : 'hidden lg:block'
            } lg:col-span-7 xl:col-span-8 h-[62vh] sm:h-[68vh] lg:h-[72vh] min-h-[420px] lg:min-h-[540px] relative rounded-2xl overflow-hidden border border-slate-800 shadow-2xl`}
        >
          <FloodMap
            hazardZones={hazardZones}
            incidents={incidents}
            reliefCenters={reliefCenters}
            activeDispatchRoute={activeDispatchRoute}
            selectedCoords={selectedCoords}
            focusedIncident={focusedIncident}
            onSelectLocation={setSelectedCoords}
          />
          <div className="hidden xl:block absolute bottom-6 left-4 z-[1000] max-w-[300px] bg-slate-900/90 backdrop-blur-md border border-slate-700/80 px-3.5 py-2 rounded-xl text-xs text-slate-300 shadow-xl">
            Click anywhere on the map (or <strong>Use My GPS</strong>) to drop a pin, then click{' '}
            <strong>Report Incident</strong>.
          </div>
        </div>

        <div
          className={`${mobileTab === 'feed' ? 'block' : 'hidden lg:block'
            } lg:col-span-5 xl:col-span-4 lg:h-[72vh] lg:min-h-[540px]`}
        >
          <IncidentSidebar
            incidents={incidents}
            user={user}
            focusedIncidentId={focusedIncident?._id}
            onSelectIncident={(inc) => {
              setFocusedIncident({ ...inc });
              setMobileTab('map');
            }}
            onShowDispatchRoute={(route) => {
              setActiveDispatchRoute(route);
              setMobileTab('map');
            }}
            onDispatched={(updated) =>
              setIncidents((prev) => prev.map((i) => (i._id === updated._id ? updated : i)))
            }
            onDeleted={(deletedId) => {
              setIncidents((prev) => prev.filter((i) => i._id !== deletedId));
              setFocusedIncident((prev) => (prev?._id === deletedId ? null : prev));
              setActiveDispatchRoute((prev) => (prev?.incidentId === deletedId ? null : prev));
            }}
          />
        </div>
      </main>

      {/* Mobile Bottom Thumb-Zone Action Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-[1200] bg-slate-900/95 backdrop-blur-lg border-t border-slate-800 px-3.5 py-2.5 shadow-2xl">
        {user ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="flex items-center justify-center gap-1.5 bg-slate-800 active:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-bold py-2.5 rounded-xl transition"
            >
              <LocateFixed className="w-4 h-4" />
              {locating ? 'Locating...' : selectedCoords ? 'GPS Locked ✓' : 'Use My GPS'}
            </button>

            <button
              type="button"
              onClick={handleOpenReportModal}
              className="flex items-center justify-center gap-1.5 bg-sky-600 active:bg-sky-500 text-white text-xs font-bold py-2.5 rounded-xl shadow-lg shadow-sky-950/60 transition"
            >
              <PlusCircle className="w-4 h-4" />
              Report Flood
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => quickLogin('citizen@nordex.in')}
              className="bg-slate-800 active:bg-slate-700 border border-slate-700 py-2.5 rounded-xl font-bold text-slate-100"
            >
              Citizen Login
            </button>
            <button
              type="button"
              onClick={() => quickLogin('ngo@nordex.in')}
              className="bg-emerald-700 active:bg-emerald-600 py-2.5 rounded-xl font-bold text-white"
            >
              ASDMA NGO Login
            </button>
          </div>
        )}
      </div>

      {showModal && (
        <ReportModal
          coords={selectedCoords}
          lang={lang}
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