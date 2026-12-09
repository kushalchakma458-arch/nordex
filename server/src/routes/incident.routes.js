import express from 'express';
import rateLimit from 'express-rate-limit';
import {
    createIncident,
    getIncidents,
    getHazardZones,
    dispatchResources,
    confirmDelivery,
    deleteIncident,
    upvoteIncident,
    getReliefCenters,
    getNearestDepot,
    analyzePreviewImage,
} from '../controllers/incident.controller.js';
import { protect, authorizeRoles } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = express.Router();

const aiUploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many report/AI requests. Please wait a few minutes before trying again.' },
});

router.get('/', getIncidents);
router.get('/hazard-zones', getHazardZones);
router.get('/relief-centers', getReliefCenters);
router.get('/:id/nearest-depot', protect, getNearestDepot);

router.post('/analyze-preview', protect, aiUploadLimiter, upload.single('image'), analyzePreviewImage);
router.post('/', protect, aiUploadLimiter, upload.single('image'), createIncident);

router.patch('/:id/upvote', protect, upvoteIncident);
router.patch('/:id/dispatch', protect, authorizeRoles('ngo', 'admin'), dispatchResources);
router.patch('/:id/confirm-delivery', protect, confirmDelivery);
router.delete('/:id', protect, deleteIncident);

export default router;