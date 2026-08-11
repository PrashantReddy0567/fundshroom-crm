import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import authRouter from './routes/auth';
import customersRouter from './routes/customers';
import productsRouter from './routes/products';
import inventoryRouter from './routes/inventory';
import challansRouter from './routes/challans';
import { query } from './db';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  // console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/customers', customersRouter);
app.use('/api/products', productsRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/challans', challansRouter);

// Base route for health check
app.get('/health', async (req: Request, res: Response) => {
  try {
    await query('SELECT 1');
    res.status(200).json({ status: 'OK', database: 'CONNECTED', timestamp: new Date() });
  } catch (err: any) {
    const dbUrl = process.env.DATABASE_URL || '';
    const maskedUrl = dbUrl.length > 20 
      ? `${dbUrl.substring(0, 15)}...${dbUrl.substring(dbUrl.length - 10)}` 
      : `URL_VALUE: ${dbUrl}`;
    res.status(500).json({ 
      status: 'ERROR', 
      database: 'FAILED', 
      error: err.message, 
      database_url_preview: maskedUrl,
      pghost_value: process.env.PGHOST || 'NOT_SET',
      timestamp: new Date() 
    });
  }
});

// Global 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, message: 'Resource not found' });
});

// Global error handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Internal server error'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
