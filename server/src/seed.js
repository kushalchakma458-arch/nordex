import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import connectDB from './config/db.js';
import User from './models/User.js';
import HazardZone from './models/HazardZone.js';

dotenv.config();

const seedDatabase = async () => {
    await connectDB();

    await HazardZone.deleteMany({});
    await User.deleteMany({});

    const salt = await bcrypt.genSalt(10);
    const password = await bcrypt.hash('password123', salt);

    await User.insertMany([
        {
            name: 'Kushal Chakma',
            email: 'citizen@nordex.in',
            password,
            role: 'citizen',
        },
        {
            name: 'ASDMA Rescue Unit',
            email: 'ngo@nordex.in',
            password,
            role: 'ngo',
            organization: 'Assam State Disaster Management Authority',
        },
    ]);

    await HazardZone.insertMany([
        {
            district: 'Kamrup Metro – Brahmaputra Riverfront & Jhalukbari (NRSC Very High)',
            riskLevel: 'critical',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [91.645, 26.135],
                        [91.775, 26.135],
                        [91.775, 26.205],
                        [91.645, 26.205],
                        [91.645, 26.135],
                    ],
                ],
            },
        },
        {
            district: 'Kamrup Metro – Panikhati & Chandrapur Circle (NRSC Very High)',
            riskLevel: 'critical',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [91.855, 26.205],
                        [91.915, 26.205],
                        [91.915, 26.245],
                        [91.855, 26.245],
                        [91.855, 26.205],
                    ],
                ],
            },
        },
        {
            district: 'Kamrup Metro – Sonapur & Dimoria Basin (NRSC Very High)',
            riskLevel: 'critical',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [91.940, 26.100],
                        [92.010, 26.100],
                        [92.010, 26.150],
                        [91.940, 26.150],
                        [91.940, 26.100],
                    ],
                ],
            },
        },
        {
            district: 'Golaghat – Kaziranga & Bokakhat Floodplain (NRSC Very High)',
            riskLevel: 'critical',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [93.350, 26.620],
                        [93.480, 26.620],
                        [93.480, 26.680],
                        [93.350, 26.680],
                        [93.350, 26.620],
                    ],
                ],
            },
        },
        {
            district: 'Dhemaji – Sissiborgaon Lowland Zone (NRSC High/Very High)',
            riskLevel: 'high',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [94.520, 27.450],
                        [94.620, 27.450],
                        [94.620, 27.520],
                        [94.520, 27.520],
                        [94.520, 27.450],
                    ],
                ],
            },
        },
    ]);

    console.log('Assam Flood Hazard Zones & Demo Users Seeded Successfully!');
    process.exit(0);
};

seedDatabase();