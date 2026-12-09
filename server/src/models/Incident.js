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
            enum: [
                'flash_flood',
                'river_overflow',
                'urban_waterlogging',
                'embankment_breach',
                'stranded_rescue',
                'flood',
            ],
            default: 'river_overflow',
        },
        estimatedAffectedCount: {
            type: Number,
            min: 1,
            default: 10,
        },
        actualPeopleServed: {
            type: Number,
            min: 0,
            default: null,
        },
        requestedNeeds: [{ type: String }],
        confirmedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            },
        ],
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

        aiVerification: {
            isVerified: { type: Boolean, default: false },
            confidenceScore: { type: Number, default: 0 },
            severityLevel: { type: Number, min: 1, max: 5, default: 1 },
            waterDepthEstimate: { type: String, default: 'Unknown' },
            aiSummary: { type: String, default: '' },
            emergencyGuidance: { type: String, default: '' },
            isDuplicate: { type: Boolean, default: false },
        },

        // NGO Resource Dispatch & Two-Sided SLA Fulfillment Tracking
        status: {
            type: String,
            enum: ['pending', 'verified', 'dispatched', 'delivered', 'resolved', 'rejected'],
            default: 'pending',
        },
        assignedNgo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        dispatchedResources: [{ type: String }],
        allocatedResources: [
            {
                name: { type: String, required: true },
                quantity: { type: Number, min: 1, default: 1 },
            },
        ],
        dispatchedAt: { type: Date, default: null },
        estimatedFulfillmentMinutes: { type: Number, min: 5, default: 90 },
        targetFulfillmentAt: { type: Date, default: null },
        deliveredAt: { type: Date, default: null },
        resolvedAt: { type: Date, default: null },
        onTimeFulfillment: { type: Boolean, default: null },
        citizenConfirmed: { type: Boolean, default: false },
        citizenConfirmedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

incidentSchema.index({ location: '2dsphere' });

export default mongoose.model('Incident', incidentSchema);