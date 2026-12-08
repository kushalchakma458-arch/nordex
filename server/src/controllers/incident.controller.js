import Incident from '../models/Incident.js';
import HazardZone from '../models/HazardZone.js';
import { uploadToImageKit } from '../services/storage.service.js';
import { verifyIncidentWithAI } from '../services/ai.service.js';
import { inspectImageExif } from '../utils/exifCheck.js';

const COMMON_FLOOD_NEEDS = [
    'Safe Drinking Water',
    'Dry Rations & Food',
    'Medical & ORS Kit',
    'Tarpaulin & Shelter',
];

function parseNeedsField(rawNeeds, category) {
    if (Array.isArray(rawNeeds)) {
        return rawNeeds.map((s) => String(s).trim()).filter(Boolean);
    }
    if (typeof rawNeeds === 'string' && rawNeeds.trim()) {
        try {
            const parsed = JSON.parse(rawNeeds);
            if (Array.isArray(parsed)) {
                return parsed.map((s) => String(s).trim()).filter(Boolean);
            }
        } catch {
            return rawNeeds.split(',').map((s) => s.trim()).filter(Boolean);
        }
    }
    return category === 'flood' ? COMMON_FLOOD_NEEDS : ['Emergency Relief Kit', 'First Aid Support'];
}

function normalizeAllocatedResources(resources, allocatedResources) {
    if (Array.isArray(allocatedResources) && allocatedResources.length > 0) {
        const cleanAlloc = allocatedResources
            .map((r) => ({
                name: String(r?.name || '').trim(),
                quantity: Math.max(1, parseInt(r?.quantity, 10) || 1),
            }))
            .filter((r) => r.name);

        if (cleanAlloc.length > 0) {
            const formattedTags = cleanAlloc.map((r) =>
                r.quantity > 1 ? `${r.quantity}x ${r.name}` : r.name
            );
            return { allocated: cleanAlloc, tags: formattedTags };
        }
    }

    const rawTags =
        Array.isArray(resources) && resources.length > 0
            ? resources.map((r) => String(r).trim()).filter(Boolean)
            : ['NDRF Inflatable Boat', 'Medical Relief Kit'];

    const allocated = rawTags.map((tag) => {
        const match = tag.match(/^(\d+)\s*x\s+(.+)$/i);
        if (match) {
            return { quantity: Math.max(1, parseInt(match[1], 10)), name: match[2].trim() };
        }
        return { quantity: 1, name: tag };
    });

    return { allocated, tags: rawTags };
}

function getDefaultEtaMinutes(severityLevel, hazardZone) {
    if (severityLevel >= 4) return 45;
    if (hazardZone?.riskLevel === 'critical') return 60;
    if (hazardZone) return 90;
    return 120;
}

// POST /api/incidents - Citizen submits geotagged report + photo
export const createIncident = async (req, res) => {
    try {
        const {
            title,
            description,
            category,
            longitude,
            latitude,
            addressText,
            estimatedAffectedCount,
            requestedNeeds,
        } = req.body;

        if (!req.file) {
            return res.status(400).json({ message: 'Photo proof is required' });
        }
        if (longitude === undefined || latitude === undefined) {
            return res.status(400).json({ message: 'GPS coordinates (longitude, latitude) are required' });
        }

        const lng = parseFloat(longitude);
        const lat = parseFloat(latitude);
        const point = { type: 'Point', coordinates: [lng, lat] };
        const resolvedCategory = category || 'flood';
        const parsedAffectedCount = Math.max(1, parseInt(estimatedAffectedCount, 10) || 10);
        const parsedNeeds = parseNeedsField(requestedNeeds, resolvedCategory);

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
                category: resolvedCategory,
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
            category: resolvedCategory,
            estimatedAffectedCount: parsedAffectedCount,
            requestedNeeds: parsedNeeds,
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

// PATCH /api/incidents/:id/dispatch - NGO/Admin dispatches resources or marks delivered/resolved
export const dispatchResources = async (req, res) => {
    try {
        const { status, resources, allocatedResources, estimatedFulfillmentMinutes } = req.body;
        const existing = await Incident.findById(req.params.id);

        if (!existing) {
            return res.status(404).json({ message: 'Incident not found' });
        }

        const nextStatus = status || 'dispatched';
        const { allocated, tags } = normalizeAllocatedResources(
            resources,
            allocatedResources || existing.allocatedResources
        );

        const updateFields = {
            assignedNgo: req.user._id,
            status: nextStatus,
            dispatchedResources: tags,
            allocatedResources: allocated,
        };

        if (nextStatus === 'dispatched') {
            const dispatchedAt = existing.dispatchedAt ? new Date(existing.dispatchedAt) : new Date();
            const etaMinutes = Math.max(
                5,
                parseInt(estimatedFulfillmentMinutes, 10) ||
                existing.estimatedFulfillmentMinutes ||
                getDefaultEtaMinutes(existing.aiVerification?.severityLevel || 2, null)
            );
            updateFields.dispatchedAt = dispatchedAt;
            updateFields.estimatedFulfillmentMinutes = etaMinutes;
            updateFields.targetFulfillmentAt = new Date(dispatchedAt.getTime() + etaMinutes * 60 * 1000);
        }

        if (nextStatus === 'delivered' || nextStatus === 'resolved') {
            const now = new Date();
            const dispatchedAt = existing.dispatchedAt ? new Date(existing.dispatchedAt) : existing.createdAt;
            const targetAt = existing.targetFulfillmentAt
                ? new Date(existing.targetFulfillmentAt)
                : new Date(
                    new Date(dispatchedAt).getTime() +
                    (existing.estimatedFulfillmentMinutes || 90) * 60 * 1000
                );

            const deliveredAt = existing.deliveredAt ? new Date(existing.deliveredAt) : now;

            updateFields.dispatchedAt = dispatchedAt;
            updateFields.targetFulfillmentAt = targetAt;
            updateFields.deliveredAt = deliveredAt;
            updateFields.onTimeFulfillment = deliveredAt <= targetAt;

            if (nextStatus === 'resolved') {
                updateFields.resolvedAt = now;
                if (existing.actualPeopleServed === null) {
                    updateFields.actualPeopleServed = existing.estimatedAffectedCount || 10;
                }
            }
        }

        const updated = await Incident.findByIdAndUpdate(req.params.id, updateFields, {
            returnDocument: 'after',
        })
            .populate('reportedBy', 'name email')
            .populate('assignedNgo', 'name organization');

        req.io.emit('incident:updated', updated);
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// PATCH /api/incidents/:id/confirm-delivery - Citizen confirms aid reached the ground
export const confirmDelivery = async (req, res) => {
    try {
        const existing = await Incident.findById(req.params.id);

        if (!existing) {
            return res.status(404).json({ message: 'Incident not found' });
        }

        const isReporter = String(existing.reportedBy) === String(req.user._id);
        const isAdmin = req.user.role === 'admin';

        if (!isReporter && !isAdmin) {
            return res.status(403).json({
                message: 'Only the citizen who reported this incident can confirm aid receipt.',
            });
        }

        if (existing.status !== 'delivered' && existing.status !== 'dispatched') {
            return res.status(400).json({
                message: 'Aid must be dispatched or marked delivered before confirming receipt.',
            });
        }

        const now = new Date();
        const dispatchedAt = existing.dispatchedAt ? new Date(existing.dispatchedAt) : existing.createdAt;
        const targetAt = existing.targetFulfillmentAt
            ? new Date(existing.targetFulfillmentAt)
            : new Date(
                new Date(dispatchedAt).getTime() +
                (existing.estimatedFulfillmentMinutes || 90) * 60 * 1000
            );

        const deliveredAt = existing.deliveredAt ? new Date(existing.deliveredAt) : now;
        const rawServed = parseInt(req.body?.actualPeopleServed, 10);
        const verifiedServed = Number.isNaN(rawServed)
            ? existing.estimatedAffectedCount || 10
            : Math.max(0, rawServed);

        const updated = await Incident.findByIdAndUpdate(
            req.params.id,
            {
                status: 'resolved',
                deliveredAt,
                resolvedAt: now,
                onTimeFulfillment: deliveredAt <= targetAt,
                citizenConfirmed: true,
                citizenConfirmedAt: now,
                actualPeopleServed: verifiedServed,
            },
            { returnDocument: 'after' }
        )
            .populate('reportedBy', 'name email')
            .populate('assignedNgo', 'name organization');

        req.io.emit('incident:updated', updated);
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// DELETE /api/incidents/:id - Remove an incident from MongoDB and broadcast deletion
export const deleteIncident = async (req, res) => {
    try {
        const incident = await Incident.findById(req.params.id);

        if (!incident) {
            return res.status(404).json({ message: 'Incident not found' });
        }

        const isReporter = String(incident.reportedBy) === String(req.user._id);
        const isNgoOrAdmin = req.user.role === 'ngo' || req.user.role === 'admin';

        if (!isReporter && !isNgoOrAdmin) {
            return res.status(403).json({
                message: 'You are not authorized to delete this incident',
            });
        }

        await Incident.findByIdAndDelete(req.params.id);

        req.io.emit('incident:deleted', { id: req.params.id });
        res.json({ message: 'Incident deleted successfully', id: req.params.id });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};