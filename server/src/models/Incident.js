import mongoose from 'mongoose';

const incidentSchema = new mongoose.Schema(
    {
        reportedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        title: { type: String, required: true, trim: true },
        description: { type: String, required: true },
        category: {
            type: String,
            enum: ['flood', 'landslide', 'road_blockage', 'medical_emergency', 'infrastructure'],
            default: 'flood',
        },
        // GeoJSON Point for $near and $geoWithin spatial queries
        location: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point',
                required: true,
            },
            coordinates: {
                type: [Number], // [longitude, latitude]
                required: true,
            },
        },
        addressText: { type: String, default: '' },
        imageUrl: { type: String, required: true },
        imageFileId: { type: String, default: '' },

        // AI Verification & Risk Metadata
        aiVerification: {
            isVerified: { type: Boolean, default: false },
            confidenceScore: { type: Number, default: 0 }, // 0 to 100
            severityLevel: { type: Number, min: 1, max: 5, default: 1 },
            aiSummary: { type: String, default: '' },
            emergencyGuidance: { type: String, default: '' },
            isDuplicate: { type: Boolean, default: false },
        },

        // NGO Resource Dispatch Status
        status: {
            type: String,
            enum: ['pending', 'verified', 'dispatched', 'resolved', 'rejected'],
            default: 'pending',
        },
        assignedNgo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        dispatchedResources: [{ type: String }], // e.g., ["Rescue Boat", "Medical Kit"]
    },
    { timestamps: true }
);

// Required 2dsphere index for spatial queries ($near, $geoWithin)
incidentSchema.index({ location: '2dsphere' });

export default mongoose.model('Incident', incidentSchema);