import express from 'express';
import {
    createIncident,
    getIncidents,
    getHazardZones,
    dispatchResources,
} from '../controllers/incident.controller.js';
import { protect, authorizeRoles } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = express.Router();

router.get('/', getIncidents);
router.get('/hazard-zones', getHazardZones);
router.post('/', protect, upload.single('image'), createIncident);
router.patch('/:id/dispatch', protect, authorizeRoles('ngo', 'admin'), dispatchResources);

export default router;