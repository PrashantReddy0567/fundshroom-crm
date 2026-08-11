import { Router, Response } from 'express';
import { query } from '../db';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';

const router = Router();

// Validation helper
const validateCustomer = (body: any) => {
  const { name, mobile, email, business_name, customer_type, status } = body;
  const errors: string[] = [];

  if (!name || name.trim().length === 0) errors.push('Customer Name is required');
  if (!mobile || !/^\d{10,15}$/.test(mobile.trim())) errors.push('Valid Mobile Number is required (10-15 digits)');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.push('Valid Email is required');
  if (!business_name || business_name.trim().length === 0) errors.push('Business Name is required');
  
  const validTypes = ['Retail', 'Wholesale', 'Distributor'];
  if (!customer_type || !validTypes.includes(customer_type)) {
    errors.push('Customer Type must be Retail, Wholesale, or Distributor');
  }

  const validStatuses = ['Lead', 'Active', 'Inactive'];
  if (!status || !validStatuses.includes(status)) {
    errors.push('Status must be Lead, Active, or Inactive');
  }

  return errors;
};

// GET /api/customers - List with pagination, search, status, type filtering
// Role: Admin, Sales, Accounts
router.get('/', authenticate, authorize(['ADMIN', 'SALES', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string || '1');
  const limit = parseInt(req.query.limit as string || '10');
  const offset = (page - 1) * limit;
  const search = (req.query.search as string || '').trim();
  const status = req.query.status as string || '';
  const type = req.query.type as string || '';

  try {
    let queryText = 'SELECT * FROM customers WHERE 1=1';
    const queryParams: any[] = [];
    let paramIndex = 1;

    if (search) {
      queryText += ` AND (name ILIKE $${paramIndex} OR email ILIKE $${paramIndex} OR business_name ILIKE $${paramIndex})`;
      queryParams.push(`%${search}%`);
      paramIndex++;
    }

    if (status) {
      queryText += ` AND status = $${paramIndex}`;
      queryParams.push(status);
      paramIndex++;
    }

    if (type) {
      queryText += ` AND customer_type = $${paramIndex}`;
      queryParams.push(type);
      paramIndex++;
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
  } catch (err: any) {
    console.error('Fetch customers error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// GET /api/customers/:id - Single customer details
// Role: Admin, Sales, Accounts
router.get('/:id', authenticate, authorize(['ADMIN', 'SALES', 'ACCOUNTS']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const customerRes = await query('SELECT * FROM customers WHERE id = $1', [id]);
    if (customerRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    return res.status(200).json({ success: true, data: customerRes.rows[0] });
  } catch (err) {
    console.error('Fetch customer error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// POST /api/customers - Add Customer
// Role: Admin, Sales
router.post('/', authenticate, authorize(['ADMIN', 'SALES']), async (req: AuthRequest, res: Response) => {
  const errors = validateCustomer(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }

  const { name, mobile, email, business_name, gst_number, customer_type, address, status, follow_up_date, notes } = req.body;

  try {
    // Check if email already exists
    const existing = await query('SELECT id FROM customers WHERE email = $1', [email.trim()]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ success: false, message: 'Customer with this email already exists' });
    }

    const insertText = `
      INSERT INTO customers (name, mobile, email, business_name, gst_number, customer_type, address, status, follow_up_date, notes)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `;
    const params = [
      name.trim(),
      mobile.trim(),
      email.trim().toLowerCase(),
      business_name.trim(),
      gst_number ? gst_number.trim() : null,
      customer_type,
      address.trim(),
      status,
      follow_up_date || null,
      notes || null
    ];

    const result = await query(insertText, params);
    return res.status(201).json({ success: true, message: 'Customer created successfully', data: result.rows[0] });
  } catch (err) {
    console.error('Create customer error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// PUT /api/customers/:id - Edit Customer
// Role: Admin, Sales
router.put('/:id', authenticate, authorize(['ADMIN', 'SALES']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const errors = validateCustomer(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }

  const { name, mobile, email, business_name, gst_number, customer_type, address, status, follow_up_date, notes } = req.body;

  try {
    // Check customer exists
    const customerRes = await query('SELECT id FROM customers WHERE id = $1', [id]);
    if (customerRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    // Check if new email conflicts with another customer
    const emailCheck = await query('SELECT id FROM customers WHERE email = $1 AND id <> $2', [email.trim().toLowerCase(), id]);
    if (emailCheck.rows.length > 0) {
      return res.status(409).json({ success: false, message: 'Another customer with this email already exists' });
    }

    const updateText = `
      UPDATE customers 
      SET name = $1, mobile = $2, email = $3, business_name = $4, gst_number = $5, 
          customer_type = $6, address = $7, status = $8, follow_up_date = $9, notes = $10
      WHERE id = $11
      RETURNING *
    `;
    const params = [
      name.trim(),
      mobile.trim(),
      email.trim().toLowerCase(),
      business_name.trim(),
      gst_number ? gst_number.trim() : null,
      customer_type,
      address.trim(),
      status,
      follow_up_date || null,
      notes || null,
      id
    ];

    const result = await query(updateText, params);
    return res.status(200).json({ success: true, message: 'Customer updated successfully', data: result.rows[0] });
  } catch (err) {
    console.error('Update customer error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// POST /api/customers/:id/notes - Add a follow-up note (Appends with timestamp and user)
// Role: Admin, Sales
router.post('/:id/notes', authenticate, authorize(['ADMIN', 'SALES']), async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { note } = req.body;
  if (!note || note.trim().length === 0) {
    return res.status(400).json({ success: false, message: 'Note text is required' });
  }

  try {
    const customerRes = await query('SELECT notes FROM customers WHERE id = $1', [id]);
    if (customerRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const currentNotes = customerRes.rows[0].notes || '';
    const dateStr = new Date().toLocaleString();
    const userHeader = `[${req.user?.name || 'User'} on ${dateStr}]:`;
    const formattedNote = `${userHeader} ${note.trim()}\n` + (currentNotes ? `-------------------\n${currentNotes}` : '');

    const updateRes = await query(
      'UPDATE customers SET notes = $1 WHERE id = $2 RETURNING notes',
      [formattedNote, id]
    );

    return res.status(200).json({
      success: true,
      message: 'Follow-up note added',
      notes: updateRes.rows[0].notes
    });
  } catch (err) {
    console.error('Append note error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

export default router;
