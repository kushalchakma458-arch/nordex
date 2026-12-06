import { useState } from 'react';
import { ShieldCheck, ShieldX, AlertTriangle, Truck, CheckCircle2 } from 'lucide-react';
import api from '../api/axios';

export default function IncidentSidebar({ incidents, user, onDispatched }) {
    const [filter, setFilter] = useState('verified'); // 'verified' | 'rejected'

    const verifiedList = incidents.filter((inc) => inc.status !== 'rejected');
    const rejectedList = incidents.filter((inc) => inc.status === 'rejected');
    const displayedIncidents = filter === 'verified' ? verifiedList : rejectedList;

    const handleDispatch = async (id) => {
        try {
            const { data } = await api.patch(`/incidents/${id}/dispatch`, {
                status: 'dispatched',
                resources: ['NDRF/ASDMA Rescue Boat', 'Medical Relief Kit'],
            });
            onDispatched(data);
        } catch (err) {
            alert(err.response?.data?.message || 'Dispatch failed');
        }
    };

    return (
        <aside className="w-96 bg-slate-900 border-l border-slate-800 flex flex-col h-full overflow-hidden">
            <div className="p-4 border-b border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="font-bold text-slate-100">Live Incident Feed</h2>
                        <p className="text-xs text-slate-400">Real-time AI-verified Assam crisis alerts</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-950 text-sky-300 border border-sky-800">
                        {verifiedList.length} Active
                    </span>
                </div>

                {/* Filter Tabs: Verified vs AI Rejected */}
                <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-lg text-xs">
                    <button
                        onClick={() => setFilter('verified')}
                        className={`py-1.5 rounded-md font-semibold transition ${filter === 'verified'
                                ? 'bg-slate-800 text-sky-300 shadow'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                    >
                        Verified ({verifiedList.length})
                    </button>
                    <button
                        onClick={() => setFilter('rejected')}
                        className={`py-1.5 rounded-md font-semibold transition ${filter === 'rejected'
                                ? 'bg-red-950/80 text-red-300 shadow'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                    >
                        AI Rejected ({rejectedList.length})
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {displayedIncidents.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-10">
                        {filter === 'verified'
                            ? 'No verified incidents yet. Drop a pin on the map to report.'
                            : 'No spam or fake reports blocked by AI yet.'}
                    </p>
                )}

                {displayedIncidents.map((inc) => {
                    const sev = inc.aiVerification?.severityLevel || 2;
                    const isDispatched = inc.status === 'dispatched' || inc.status === 'resolved';
                    const isRejected = inc.status === 'rejected';

                    return (
                        <div
                            key={inc._id}
                            className={`border rounded-xl p-3 space-y-2 ${isRejected
                                    ? 'bg-red-950/20 border-red-900/60'
                                    : 'bg-slate-800/70 border-slate-700/80'
                                }`}
                        >
                            <div className="flex gap-2.5">
                                <img
                                    src={inc.imageUrl}
                                    alt={inc.title}
                                    className="w-20 h-20 object-cover rounded-lg shrink-0 bg-slate-950"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1">
                                        <h3 className="font-semibold text-sm text-slate-100 truncate">{inc.title}</h3>
                                        <span
                                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${isRejected
                                                    ? 'bg-red-950 text-red-300 border border-red-800'
                                                    : sev >= 4
                                                        ? 'bg-red-950 text-red-300 border border-red-800'
                                                        : 'bg-amber-950 text-amber-300 border border-amber-800'
                                                }`}
                                        >
                                            {isRejected ? 'BLOCKED' : `SEV ${sev}/5`}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate">{inc.addressText}</p>
                                    <div
                                        className={`flex items-center gap-1 mt-1 text-[11px] ${isRejected ? 'text-red-400' : 'text-emerald-400'
                                            }`}
                                    >
                                        {isRejected ? (
                                            <ShieldX className="w-3.5 h-3.5" />
                                        ) : (
                                            <ShieldCheck className="w-3.5 h-3.5" />
                                        )}
                                        <span>AI Confidence: {inc.aiVerification?.confidenceScore}%</span>
                                    </div>
                                </div>
                            </div>

                            <p className="text-xs text-slate-300 leading-relaxed">
                                {inc.aiVerification?.aiSummary}
                            </p>

                            {inc.aiVerification?.isDuplicate && !isRejected && (
                                <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-950/50 px-2 py-1 rounded">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Cluster alert: Similar report within 300m</span>
                                </div>
                            )}

                            <div className="pt-1 flex items-center justify-between border-t border-slate-700/60">
                                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                                    Status:{' '}
                                    <span className={isRejected ? 'text-red-400' : 'text-sky-400'}>
                                        {inc.status}
                                    </span>
                                </span>

                                {!isRejected && (user?.role === 'ngo' || user?.role === 'admin') && !isDispatched && (
                                    <button
                                        onClick={() => handleDispatch(inc._id)}
                                        className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition"
                                    >
                                        <Truck className="w-3.5 h-3.5" />
                                        Dispatch Rescue
                                    </button>
                                )}

                                {isDispatched && (
                                    <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Unit En Route
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </aside>
    );
}