import { Router, Response } from 'express';
import { query, getClient } from '../db';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';

const router = Router();

// GET /api/inventory/movements - Get log of stock movements (paginated)
// Role: Admin, Sales, Warehouse, Accounts
router.get('/movements', authenticate, authorize(['ADMIN', 'SALES', 'WAREHOUSE', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string || '1');
  const limit = parseInt(req.query.limit as string || '10');
  const offset = (page - 1) * limit;
  const productId = req.query.productId ? parseInt(req.query.productId as string) : null;

  try {
    let queryText = `
      SELECT sm.*, p.name as product_name, p.sku as product_sku, u.name as user_name
      FROM stock_movements sm
      JOIN products p ON sm.product_id = p.id
      LEFT JOIN users u ON sm.created_by = u.id
      WHERE 1=1
    `;
    const queryParams: any[] = [];
    let paramIndex = 1;

    if (productId) {
      queryText += ` AND sm.product_id = $${paramIndex}`;
      queryParams.push(productId);
      paramIndex++;
    }

    // Get count
    const countQueryText = `
      SELECT COUNT(*) 
      FROM stock_movements sm
      WHERE 1=1
      ${productId ? `AND sm.product_id = $1` : ''}
    `;
    const countRes = await query(countQueryText, productId ? [productId] : []);
    const totalItems = parseInt(countRes.rows[0].count);
    const totalPages = Math.ceil(totalItems / limit);

    // Get data
    queryText += ` ORDER BY sm.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(limit, offset);

    const movementsRes = await query(queryText, queryParams);

    return res.status(200).json({
      success: true,
      data: movementsRes.rows,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages
      }
    });
  } catch (err) {
    console.error('Fetch movements error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// POST /api/inventory/movements - Log manual stock movement (Only ADMIN and WAREHOUSE)
// This actually updates the product's current_stock inside a transaction
router.post('/movements', authenticate, authorize(['ADMIN', 'WAREHOUSE']), async (req: AuthRequest, res: Response) => {
  const { product_id, quantity, movement_type, reason } = req.body;

  // Validation
  if (!product_id || isNaN(parseInt(product_id))) {
    return res.status(400).json({ success: false, message: 'Valid Product ID is required' });
  }
  const qty = parseInt(quantity);
  if (isNaN(qty) || qty <= 0) {
    return res.status(400).json({ success: false, message: 'Quantity must be a positive integer' });
  }
  if (!movement_type || !['IN', 'OUT'].includes(movement_type)) {
    return res.status(400).json({ success: false, message: 'Movement type must be IN or OUT' });
  }
  if (!reason || reason.trim().length === 0) {
    return res.status(400).json({ success: false, message: 'Reason is required' });
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Fetch current product stock
    const productRes = await client.query('SELECT current_stock, name, sku FROM products WHERE id = $1 FOR UPDATE', [product_id]);
    if (productRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const product = productRes.rows[0];
    let newStock = product.current_stock;

    if (movement_type === 'IN') {
      newStock += qty;
    } else {
      // OUT movement
      if (product.current_stock < qty) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for product ${product.name} (SKU: ${product.sku}). Available: ${product.current_stock}, Requested: ${qty}`
        });
      }
      newStock -= qty;
    }

    // Update product stock
    await client.query('UPDATE products SET current_stock = $1 WHERE id = $2', [newStock, product_id]);

    // Insert stock movement log
    const movementInsertText = `
      INSERT INTO stock_movements (product_id, quantity, movement_type, reason, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const movementParams = [
      product_id,
      qty,
      movement_type,
      reason.trim(),
      req.user?.id || null
    ];
    await client.query(movementInsertText, movementParams);

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: `Stock successfully updated. New stock: ${newStock}`,
      data: {
        product_id,
        sku: product.sku,
        name: product.name,
        previous_stock: product.current_stock,
        current_stock: newStock
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create stock movement error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  } finally {
    client.release();
  }
});

export default router;
