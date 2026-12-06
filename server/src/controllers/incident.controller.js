import Incident from '../models/Incident.js';
import HazardZone from '../models/HazardZone.js';
import { uploadToImageKit } from '../services/storage.service.js';
import { verifyIncidentWithAI } from '../services/ai.service.js';
import { inspectImageExif } from '../utils/exifCheck.js';

// POST /api/incidents - Citizen submits geotagged report + photo
export const createIncident = async (req, res) => {
    try {
        const { title, description, category, longitude, latitude, addressText } = req.body;

        if (!req.file) {
            return res.status(400).json({ message: 'Photo proof is required' });
        }
        if (longitude === undefined || latitude === undefined) {
            return res.status(400).json({ message: 'GPS coordinates (longitude, latitude) are required' });
        }

        const lng = parseFloat(longitude);
        const lat = parseFloat(latitude);
        const point = { type: 'Point', coordinates: [lng, lat] };

        // 1. Spatial Check: Is this inside a known Assam flood hazard polygon?
        const matchedZone = await HazardZone.findOne({
            geometry: { $geoIntersects: { $geometry: point } },
        });

        // 2. Spatial Duplicate Check: Any active verified report within 300 meters in the last 6 hours?
        const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
        const nearbyIncident = await Incident.findOne({
            status: { $in: ['verified', 'dispatched'] },
            createdAt: { $gte: sixHoursAgo },
            location: {
                $near: {
                    $geometry: point,
                    $maxDistance: 300,
                },
            },
        });

        // 2b. Inspect EXIF metadata from uploaded buffer (timestamps / device tags)
        const exifInfo = await inspectImageExif(req.file.buffer);

        // 3. Run Gemini Multimodal Verification + ImageKit CDN Upload in parallel
        const [aiResult, uploadedImage] = await Promise.all([
            verifyIncidentWithAI({
                title,
                description,
                category: category || 'flood',
                imageBuffer: req.file.buffer,
                mimeType: req.file.mimetype,
                hazardZone: matchedZone,
                isDuplicate: Boolean(nearbyIncident),
                exifInfo,
            }),
            uploadToImageKit(req.file.buffer, req.file.originalname),
        ]);

        const incident = await Incident.create({
            reportedBy: req.user._id,
            title,
            description,
            category: category || 'flood',
            location: point,
            addressText: addressText || matchedZone?.district || 'Assam',
            imageUrl: uploadedImage.url,
            imageFileId: uploadedImage.fileId,
            aiVerification: {
                isVerified: aiResult.isVerified,
                confidenceScore: aiResult.confidenceScore,
                severityLevel: aiResult.severityLevel,
                aiSummary: aiResult.aiSummary,
                emergencyGuidance: aiResult.emergencyGuidance,
                isDuplicate: Boolean(nearbyIncident),
            },
            status: aiResult.isVerified ? 'verified' : 'rejected',
        });

        const populatedIncident = await incident.populate('reportedBy', 'name email');

        // Broadcast live event to all NGO/Admin dashboards via Socket.io
        req.io.emit('incident:new', populatedIncident);

        res.status(201).json({
            incident: populatedIncident,
            hazardZone: matchedZone ? { district: matchedZone.district, riskLevel: matchedZone.riskLevel } : null,
            possibleDuplicate: Boolean(nearbyIncident),
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// GET /api/incidents - Fetch all incidents (supports ?lng=...&lat=...&radius=5000)
export const getIncidents = async (req, res) => {
    try {
        const { lng, lat, radius } = req.query;
        const query = {};

        if (lng && lat) {
            query.location = {
                $near: {
                    $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
                    $maxDistance: parseInt(radius, 10) || 10000,
                },
            };
        }

        const incidents = await Incident.find(query)
            .populate('reportedBy', 'name email')
            .populate('assignedNgo', 'name organization')
            .sort({ createdAt: -1 });

        res.json(incidents);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// GET /api/incidents/hazard-zones - Fetch Assam flood polygons for map overlay
export const getHazardZones = async (req, res) => {
    try {
        const zones = await HazardZone.find({});
        res.json(zones);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// PATCH /api/incidents/:id/dispatch - NGO/Admin dispatches rescue resources
export const dispatchResources = async (req, res) => {
    try {
        const { status, resources } = req.body;

        const updated = await Incident.findByIdAndUpdate(
            req.params.id,
            {
                status: status || 'dispatched',
                assignedNgo: req.user._id,
                dispatchedResources: resources || ['Rescue Boat', 'First Aid Kit'],
            },
            { returnDocument: 'after' }
        )
            .populate('reportedBy', 'name email')
            .populate('assignedNgo', 'name organization');

        if (!updated) {
            return res.status(404).json({ message: 'Incident not found' });
        }

        req.io.emit('incident:updated', updated);
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};