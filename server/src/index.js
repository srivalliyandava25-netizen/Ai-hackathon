import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/authRoutes.js';
import careerRoutes from './routes/careerRoutes.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const allowedOrigins = [
  'http://localhost:5173',
  'https://ai-hackathon-1-nnyo.onrender.com',
];

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/career', careerRoutes);

const server = app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

server.on('error', (error) => {
  console.error('HTTP server failed to start:', error);
  process.exitCode = 1;
});

async function connectToMongoDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection failed; continuing without database:', error);
  }
}

connectToMongoDB();
