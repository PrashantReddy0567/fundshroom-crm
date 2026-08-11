import { Router, Response } from 'express';
import { query, getClient } from '../db';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';

const router = Router();

// Validation helper
const validateProduct = (body: any) => {
  const { name, sku, category, unit_price, current_stock, min_stock_alert, warehouse_location } = body;
  const errors: string[] = [];

  if (!name || name.trim().length === 0) errors.push('Product name is required');
  if (!sku || sku.trim().length === 0) errors.push('SKU is required');
  if (!category || category.trim().length === 0) errors.push('Category is required');
  
  const price = parseFloat(unit_price);
  if (isNaN(price) || price < 0) errors.push('Unit price must be a positive number');

  const stock = parseInt(current_stock);
  if (isNaN(stock) || stock < 0) errors.push('Current stock must be a non-negative integer');

  const minStock = parseInt(min_stock_alert);
  if (isNaN(minStock) || minStock < 0) errors.push('Minimum stock alert must be a non-negative integer');

  if (!warehouse_location || warehouse_location.trim().length === 0) {
    errors.push('Warehouse location is required');
  }

  return errors;
};

// GET /api/products - Get paginated and filtered list of products
// Role: Admin, Sales, Warehouse, Accounts
router.get('/', authenticate, authorize(['ADMIN', 'SALES', 'WAREHOUSE', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string || '1');
  const limit = parseInt(req.query.limit as string || '10');
  const offset = (page - 1) * limit;
  const search = (req.query.search as string || '').trim();
  const category = (req.query.category as string || '').trim();
  const lowStock = req.query.lowStock === 'true';

  try {
    let queryText = 'SELECT * FROM products WHERE 1=1';
    const queryParams: any[] = [];
    let paramIndex = 1;

    if (search) {
      queryText += ` AND (name ILIKE $${paramIndex} OR sku ILIKE $${paramIndex})`;
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    if (category) {
      queryText += ` AND category = $${paramIndex}`;
      queryParams.push(category);
      paramIndex++;
    }

    if (lowStock) {
      queryText += ` AND current_stock <= min_stock_alert`;
    }

    // Get count for pagination
    const countQueryText = queryText.replace('SELECT *', 'SELECT COUNT(*)');
    const countRes = await query(countQueryText, queryParams);
    const totalItems = parseInt(countRes.rows[0].count);
    const totalPages = Math.ceil(totalItems / limit);

    // Get data
    queryText += ` ORDER BY name ASC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(limit, offset);

    const dataRes = await query(queryText, queryParams);

    return res.status(200).json({
      success: true,
      data: dataRes.rows,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages
      }
    });
  } catch (err) {
    console.error('Fetch products error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// GET /api/products/:id - Single product details
// Role: Admin, Sales, Warehouse, Accounts
router.get('/:id', authenticate, authorize(['ADMIN', 'SALES', 'WAREHOUSE', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const productRes = await query('SELECT * FROM products WHERE id = $1', [id]);
    if (productRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    return res.status(200).json({ success: true, data: productRes.rows[0] });
  } catch (err) {
    console.error('Fetch product error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// POST /api/products - Add product (Only ADMIN and WAREHOUSE)
// Also logs an initial stock movement
router.post('/', authenticate, authorize(['ADMIN', 'WAREHOUSE']), async (req: AuthRequest, res: Response) => {
  const errors = validateProduct(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }

  const { name, sku, category, unit_price, current_stock, min_stock_alert, warehouse_location } = req.body;
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Check unique SKU
    const existing = await client.query('SELECT id FROM products WHERE sku = $1', [sku.trim()]);
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ success: false, message: `Product with SKU ${sku} already exists` });
    }

    const insertText = `
      INSERT INTO products (name, sku, category, unit_price, current_stock, min_stock_alert, warehouse_location)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;
    const params = [
      name.trim(),
      sku.trim().toUpperCase(),
      category.trim(),
      parseFloat(unit_price),
      parseInt(current_stock),
      parseInt(min_stock_alert),
      warehouse_location.trim()
    ];

    const result = await client.query(insertText, params);
    const newProduct = result.rows[0];

    // Log initial stock movement if quantity > 0
    if (newProduct.current_stock > 0) {
      await client.query(
        `INSERT INTO stock_movements (product_id, quantity, movement_type, reason, created_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [newProduct.id, newProduct.current_stock, 'IN', 'Initial Stock Addition', req.user?.id || null]
      );
    }

    await client.query('COMMIT');
    return res.status(201).json({ success: true, message: 'Product created successfully', data: newProduct });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create product error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  } finally {
    client.release();
  }
});

// PUT /api/products/:id - Edit product details (Only ADMIN and WAREHOUSE)
// Editing details doesn't log a stock movement, unless stock is explicitly adjusted (handled in a separate endpoint or here via difference)
// To keep things simple and secure, editing a product details (unit price, name, etc.) shouldn't change stock level.
// We can forbid updating `current_stock` directly via this PUT API, forcing them to use the Stock Movements API to change stock levels!
// This is an EXCELLENT business practice. Let's enforce that!
router.put('/:id', authenticate, authorize(['ADMIN', 'WAREHOUSE']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const errors = validateProduct(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }

  const { name, sku, category, unit_price, min_stock_alert, warehouse_location } = req.body;

  try {
    const productRes = await query('SELECT sku FROM products WHERE id = $1', [id]);
    if (productRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Check SKU conflict
    const skuConflict = await query('SELECT id FROM products WHERE sku = $1 AND id <> $2', [sku.trim().toUpperCase(), id]);
    if (skuConflict.rows.length > 0) {
      return res.status(409).json({ success: false, message: `Another product with SKU ${sku} already exists` });
    }

    // Update fields except current_stock
    const updateText = `
      UPDATE products 
      SET name = $1, sku = $2, category = $3, unit_price = $4, min_stock_alert = $5, warehouse_location = $6
      WHERE id = $7
      RETURNING *
    `;
    const params = [
      name.trim(),
      sku.trim().toUpperCase(),
      category.trim(),
      parseFloat(unit_price),
      parseInt(min_stock_alert),
      warehouse_location.trim(),
      id
    ];

    const result = await query(updateText, params);
    return res.status(200).json({ success: true, message: 'Product updated successfully', data: result.rows[0] });
  } catch (err) {
    console.error('Update product error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

export default router;
