import { Router, Response } from 'express';
import { query, getClient } from '../db';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';

const router = Router();

// GET /api/challans - List challans (paginated)
// Role: Admin, Sales, Accounts
router.get('/', authenticate, authorize(['ADMIN', 'SALES', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string || '1');
  const limit = parseInt(req.query.limit as string || '10');
  const offset = (page - 1) * limit;

  try {
    const countRes = await query('SELECT COUNT(*) FROM challans');
    const totalItems = parseInt(countRes.rows[0].count);
    const totalPages = Math.ceil(totalItems / limit);

    const dataRes = await query(`
      SELECT c.*, cust.name as customer_name, cust.business_name as customer_business, u.name as creator_name
      FROM challans c
      JOIN customers cust ON c.customer_id = cust.id
      LEFT JOIN users u ON c.created_by = u.id
      ORDER BY c.created_at DESC
      LIMIT $1 OFFSET $2
    `, [limit, offset]);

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
    console.error('Fetch challans error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// GET /api/challans/:id - Single challan details including snapshot items
// Role: Admin, Sales, Accounts
router.get('/:id', authenticate, authorize(['ADMIN', 'SALES', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;

  try {
    const challanRes = await query(`
      SELECT c.*, cust.name as customer_name, cust.business_name as customer_business, cust.email as customer_email, cust.mobile as customer_mobile, cust.address as customer_address, u.name as creator_name
      FROM challans c
      JOIN customers cust ON c.customer_id = cust.id
      LEFT JOIN users u ON c.created_by = u.id
      WHERE c.id = $1
    `, [id]);

    if (challanRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Challan not found' });
    }

    const itemsRes = await query(`
      SELECT ci.*, p.warehouse_location
      FROM challan_items ci
      LEFT JOIN products p ON ci.product_id = p.id
      WHERE ci.challan_id = $1
    `, [id]);

    return res.status(200).json({
      success: true,
      data: {
        ...challanRes.rows[0],
        items: itemsRes.rows
      }
    });
  } catch (err) {
    console.error('Fetch challan error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// POST /api/challans - Create Challan (Draft or Confirmed)
// Role: Admin, Sales
router.post('/', authenticate, authorize(['ADMIN', 'SALES']), async (req: AuthRequest, res: Response) => {
  const { customer_id, status, items } = req.body;

  // Validations
  if (!customer_id || isNaN(parseInt(customer_id))) {
    return res.status(400).json({ success: false, message: 'Valid Customer ID is required' });
  }
  const isDraft = status === 'Draft';
  const isConfirmed = status === 'Confirmed';
  if (!isDraft && !isConfirmed) {
    return res.status(400).json({ success: false, message: "Status must be 'Draft' or 'Confirmed'" });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'At least one product item is required' });
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    // 1. Lock table to generate unique sequential challan number CH-XXXXXX safely
    await client.query('LOCK TABLE challans IN EXCLUSIVE MODE');
    const maxIdRes = await client.query('SELECT COALESCE(MAX(id), 0) as max_id FROM challans');
    const nextId = parseInt(maxIdRes.rows[0].max_id) + 1;
    const challanNumber = `CH-${String(nextId).padStart(6, '0')}`;

    // Verify Customer exists
    const customerCheck = await client.query('SELECT id FROM customers WHERE id = $1', [customer_id]);
    if (customerCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    // 2. Fetch and check products. Snapshots of info are stored
    const processedItems = [];
    let totalQty = 0;

    for (const item of items) {
      const prodId = parseInt(item.product_id);
      const qty = parseInt(item.quantity);

      if (isNaN(prodId) || isNaN(qty) || qty <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'Each item must have a valid product_id and a quantity greater than 0' });
      }

      // Lock product row to prevent race conditions during check and decrement
      const prodRes = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [prodId]);
      if (prodRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: `Product with ID ${prodId} not found` });
      }

      const product = prodRes.rows[0];

      // Check stock if challan is Confirmed
      if (isConfirmed && product.current_stock < qty) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for product ${product.name} (SKU: ${product.sku}). Available: ${product.current_stock}, Requested: ${qty}`
        });
      }

      totalQty += qty;
      processedItems.push({
        product_id: product.id,
        product_name: product.name,
        sku: product.sku,
        unit_price: product.unit_price,
        quantity: qty,
        current_stock: product.current_stock
      });
    }

    // 3. Create Challan Header
    const challanInsert = `
      INSERT INTO challans (challan_number, customer_id, total_quantity, status, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const challanRes = await client.query(challanInsert, [
      challanNumber,
      customer_id,
      totalQty,
      status,
      req.user?.id || null
    ]);
    const challan = challanRes.rows[0];

    // 4. Save items & update stocks if Confirmed
    for (const item of processedItems) {
      // Save item (Snapshotting details)
      await client.query(`
        INSERT INTO challan_items (challan_id, product_id, product_name, sku, unit_price, quantity)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [challan.id, item.product_id, item.product_name, item.sku, item.unit_price, item.quantity]);

      if (isConfirmed) {
        // Reduce stock
        await client.query(`
          UPDATE products 
          SET current_stock = current_stock - $1 
          WHERE id = $2
        `, [item.quantity, item.product_id]);

        // Create stock movement record
        await client.query(`
          INSERT INTO stock_movements (product_id, quantity, movement_type, reason, created_by)
          VALUES ($1, $2, $3, $4, $5)
        `, [item.product_id, item.quantity, 'OUT', `Sales Challan ${challanNumber} Confirmed`, req.user?.id || null]);
      }
    }

    await client.query('COMMIT');
    return res.status(201).json({
      success: true,
      message: `Challan ${challanNumber} created successfully as ${status}`,
      data: challan
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create challan error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  } finally {
    client.release();
  }
});

// PUT /api/challans/:id/confirm - Transition a Draft challan to Confirmed (Reduces stock)
// Role: Admin, Sales
router.put('/:id/confirm', authenticate, authorize(['ADMIN', 'SALES']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Lock and get Challan
    const challanRes = await client.query('SELECT * FROM challans WHERE id = $1 FOR UPDATE', [id]);
    if (challanRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Challan not found' });
    }

    const challan = challanRes.rows[0];
    if (challan.status !== 'Draft') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: `Only Draft challans can be confirmed. Current status: ${challan.status}` });
    }

    // Get items
    const itemsRes = await client.query('SELECT * FROM challan_items WHERE challan_id = $1', [id]);
    const items = itemsRes.rows;

    // Check stock for all products
    for (const item of items) {
      if (!item.product_id) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: `Cannot confirm challan: Product ${item.product_name} no longer exists in inventory.` });
      }

      // Lock product row
      const prodRes = await client.query('SELECT current_stock, name, sku FROM products WHERE id = $1 FOR UPDATE', [item.product_id]);
      if (prodRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: `Product ${item.product_name} not found.` });
      }

      const product = prodRes.rows[0];
      if (product.current_stock < item.quantity) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for product ${product.name} (SKU: ${product.sku}). Available: ${product.current_stock}, Requested: ${item.quantity}`
        });
      }
    }

    // Apply stock deduction
    for (const item of items) {
      // Reduce Stock
      await client.query(`
        UPDATE products 
        SET current_stock = current_stock - $1 
        WHERE id = $2
      `, [item.quantity, item.product_id]);

      // Insert stock movement record
      await client.query(`
        INSERT INTO stock_movements (product_id, quantity, movement_type, reason, created_by)
        VALUES ($1, $2, $3, $4, $5)
      `, [item.product_id, item.quantity, 'OUT', `Sales Challan ${challan.challan_number} Confirmed`, req.user?.id || null]);
    }

    // Update status
    await client.query("UPDATE challans SET status = 'Confirmed' WHERE id = $1", [id]);

    await client.query('COMMIT');
    return res.status(200).json({ success: true, message: `Challan ${challan.challan_number} confirmed successfully` });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Confirm challan error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  } finally {
    client.release();
  }
});

// PUT /api/challans/:id/cancel - Cancel a Confirmed challan (Increments stock back, logs IN movement)
// Role: Admin, Accounts
router.put('/:id/cancel', authenticate, authorize(['ADMIN', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Lock and get Challan
    const challanRes = await client.query('SELECT * FROM challans WHERE id = $1 FOR UPDATE', [id]);
    if (challanRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Challan not found' });
    }

    const challan = challanRes.rows[0];

    // If it's already cancelled, return 400
    if (challan.status === 'Cancelled') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Challan is already cancelled' });
    }

    const prevStatus = challan.status;

    // Get items
    const itemsRes = await client.query('SELECT * FROM challan_items WHERE challan_id = $1', [id]);
    const items = itemsRes.rows;

    // If it was Confirmed, we need to return the stock levels
    if (prevStatus === 'Confirmed') {
      for (const item of items) {
        if (item.product_id) {
          // Increment stock back
          await client.query(`
            UPDATE products 
            SET current_stock = current_stock + $1 
            WHERE id = $2
          `, [item.quantity, item.product_id]);

          // Create stock movement record IN
          await client.query(`
            INSERT INTO stock_movements (product_id, quantity, movement_type, reason, created_by)
            VALUES ($1, $2, $3, $4, $5)
          `, [item.product_id, item.quantity, 'IN', `Sales Challan ${challan.challan_number} Cancelled (Stock Restored)`, req.user?.id || null]);
        }
      }
    }

    // Update status
    await client.query("UPDATE challans SET status = 'Cancelled' WHERE id = $1", [id]);

    await client.query('COMMIT');
    return res.status(200).json({ success: true, message: `Challan ${challan.challan_number} cancelled successfully` });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Cancel challan error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  } finally {
    client.release();
  }
});

export default router;
