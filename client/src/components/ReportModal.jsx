import { useState } from 'react';
import { X, Upload, MapPin, Loader2 } from 'lucide-react';
import api from '../api/axios';
import { enqueueIncident } from '../utils/offlineQueue';
import { compressIncidentImage } from '../utils/imageCompression';

export default function ReportModal({ coords, onClose, onCreated }) {
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('flood');
    const [description, setDescription] = useState('');
    const [addressText, setAddressText] = useState('');
    const [image, setImage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!image) return setError('Please attach a photo proof.');
        if (!coords) return setError('Click on the map first to drop a GPS pin.');

        setLoading(true);
        setError('');

        const preparedImage = await compressIncidentImage(image);

        const payload = {
            title,
            category,
            description,
            addressText,
            longitude: coords.lng,
            latitude: coords.lat,
            fileBlob: preparedImage,
            fileName: preparedImage.name,
        };

        try {
            if (!navigator.onLine) {
                await enqueueIncident(payload);
                onCreated({ queuedOffline: true });
                onClose();
                return;
            }

            const formData = new FormData();
            formData.append('title', title);
            formData.append('category', category);
            formData.append('description', description);
            formData.append('addressText', addressText);
            formData.append('longitude', coords.lng);
            formData.append('latitude', coords.lat);
            formData.append('image', preparedImage, preparedImage.name);

            const { data } = await api.post('/incidents', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            onCreated(data);
            onClose();
        } catch (err) {
            if (!err.response) {
                try {
                    await enqueueIncident(payload);
                    onCreated({ queuedOffline: true });
                    onClose();
                    return;
                } catch {
                    setError('Failed to save report offline.');
                }
            } else {
                setError(err.response?.data?.message || 'Failed to submit report');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md p-5 text-slate-100 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                    <h2 className="text-lg font-bold">Report Crisis Incident</h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex items-center gap-2 text-xs bg-slate-800/80 text-amber-300 px-3 py-2 rounded-lg mb-4">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>
                        GPS Pin: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                    </span>
                </div>

                {error && (
                    <div className="bg-red-950/70 border border-red-700 text-red-200 text-xs p-2.5 rounded mb-3">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3 text-sm">
                    <div>
                        <label className="block text-slate-400 text-xs mb-1">Incident Title</label>
                        <input
                            type="text"
                            required
                            placeholder="e.g., Brahmaputra embankment overflow near Fancy Bazar"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 focus:outline-none focus:border-sky-500"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-slate-400 text-xs mb-1">Category</label>
                            <select
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2"
                            >
                                <option value="flood">Flood / Waterlogging</option>
                                <option value="landslide">Landslide</option>
                                <option value="road_block">Road Blockage</option>
                                <option value="medical">Medical Rescue</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-slate-400 text-xs mb-1">Landmark / Area</label>
                            <input
                                type="text"
                                placeholder="e.g., Uzan Bazar"
                                value={addressText}
                                onChange={(e) => setAddressText(e.target.value)}
                                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-slate-400 text-xs mb-1">Situation Details</label>
                        <textarea
                            rows={3}
                            required
                            placeholder="Describe water level, stranded people, or blocked routes..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 focus:outline-none focus:border-sky-500"
                        />
                    </div>

                    <div>
                        <label className="block text-slate-400 text-xs mb-1">On-Ground Photo Proof</label>
                        <label className="flex items-center justify-center gap-2 border border-dashed border-slate-600 rounded-lg p-3 cursor-pointer hover:border-sky-400 bg-slate-800/40">
                            <Upload className="w-4 h-4 text-sky-400" />
                            <span className="text-xs text-slate-300">
                                {image ? image.name : 'Choose image file (JPG/PNG)'}
                            </span>
                            <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => setImage(e.target.files[0])}
                            />
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-50 font-semibold py-2.5 rounded-lg flex items-center justify-center gap-2 transition"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Compressing & Verifying...
                            </>
                        ) : (
                            'Submit & Verify Report'
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}