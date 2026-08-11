import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { getClient, query } from './db';

async function seed() {
  console.log('Starting database seeding...');
  const client = await getClient();

  try {
    // Read and run schema.sql
    const schemaPath = path.join(__dirname, 'schema.sql');
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found at ${schemaPath}`);
    }
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    
    console.log('Creating tables and schema...');
    await client.query('BEGIN');
    await client.query(schemaSql);
    await client.query('COMMIT');
    console.log('Tables created successfully.');

    // Start inserting seed data
    await client.query('BEGIN');

    // 1. Seed Users with Roles
    console.log('Seeding users...');
    const users = [
      { name: 'Admin User', email: 'admin@test.com', password: 'Admin@123', role: 'ADMIN' },
      { name: 'Sales User', email: 'sales@test.com', password: 'Sales@123', role: 'SALES' },
      { name: 'Warehouse User', email: 'warehouse@test.com', password: 'Warehouse@123', role: 'WAREHOUSE' },
      { name: 'Accounts User', email: 'accounts@test.com', password: 'Accounts@123', role: 'ACCOUNTS' },
    ];

    const seededUsers: { [key: string]: number } = {};

    for (const u of users) {
      const hashedPassword = await bcrypt.hash(u.password, 10);
      const res = await client.query(
        `INSERT INTO users (name, email, password, role) 
         VALUES ($1, $2, $3, $4) 
         RETURNING id`,
        [u.name, u.email, hashedPassword, u.role]
      );
      seededUsers[u.role] = res.rows[0].id;
    }
    console.log('Users seeded.');

    // 2. Seed Customers
    console.log('Seeding customers...');
    const customers = [
      {
        name: 'ABC Traders',
        mobile: '9876543210',
        email: 'abc@gmail.com',
        business_name: 'ABC Trading Company',
        gst_number: '27AAAAA1111A1Z1',
        customer_type: 'Wholesale',
        address: '123 Market Road, Mumbai, MH - 400001',
        status: 'Active',
        follow_up_date: '2026-08-15',
        notes: 'Called customer regarding pending order. Customer requested delivery next week.'
      },
      {
        name: 'XYZ Corp',
        mobile: '9812345678',
        email: 'xyz@corp.com',
        business_name: 'XYZ Corporation Private Limited',
        gst_number: '27BBBBB2222B2Z2',
        customer_type: 'Distributor',
        address: '456 Business Hub, Pune, MH - 411001',
        status: 'Lead',
        follow_up_date: '2026-08-20',
        notes: 'Interested in bulk cement purchase. Sent brochure.'
      },
      {
        name: 'John Doe',
        mobile: '9900990099',
        email: 'john.doe@gmail.com',
        business_name: 'John Retail Store',
        gst_number: null,
        customer_type: 'Retail',
        address: '789 Residential Ave, Bangalore, KA - 560001',
        status: 'Active',
        follow_up_date: '2026-08-12',
        notes: 'Regular retail customer. Prefers brick shipments.'
      }
    ];

    for (const c of customers) {
      await client.query(
        `INSERT INTO customers (name, mobile, email, business_name, gst_number, customer_type, address, status, follow_up_date, notes) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [c.name, c.mobile, c.email, c.business_name, c.gst_number, c.customer_type, c.address, c.status, c.follow_up_date, c.notes]
      );
    }
    console.log('Customers seeded.');

    // 3. Seed Products
    console.log('Seeding products...');
    const products = [
      {
        name: 'Cement Block',
        sku: 'CB001',
        category: 'Construction',
        unit_price: 45.00,
        current_stock: 500,
        min_stock_alert: 100,
        warehouse_location: 'Main Warehouse'
      },
      {
        name: 'Steel Rod',
        sku: 'SR002',
        category: 'Construction',
        unit_price: 120.00,
        current_stock: 250,
        min_stock_alert: 50,
        warehouse_location: 'Main Warehouse'
      },
      {
        name: 'Brick',
        sku: 'BK003',
        category: 'Construction',
        unit_price: 8.00,
        current_stock: 2000,
        min_stock_alert: 300,
        warehouse_location: 'Warehouse B'
      },
      {
        name: 'Concrete Mix',
        sku: 'CM004',
        category: 'Chemical',
        unit_price: 350.00,
        current_stock: 20,
        min_stock_alert: 30,
        warehouse_location: 'Warehouse B'
      }
    ];

    const seededProducts: { [key: string]: number } = {};

    for (const p of products) {
      const res = await client.query(
        `INSERT INTO products (name, sku, category, unit_price, current_stock, min_stock_alert, warehouse_location) 
         VALUES ($1, $2, $3, $4, $5, $6, $7) 
         RETURNING id`,
        [p.name, p.sku, p.category, p.unit_price, p.current_stock, p.min_stock_alert, p.warehouse_location]
      );
      seededProducts[p.sku] = res.rows[0].id;
    }
    console.log('Products seeded.');

    // 4. Seed Stock Movements (logging initial inventory load)
    console.log('Seeding initial stock movements...');
    const movements = [
      { sku: 'CB001', quantity: 500, type: 'IN', reason: 'Initial Stock Ingestion' },
      { sku: 'SR002', quantity: 250, type: 'IN', reason: 'Initial Stock Ingestion' },
      { sku: 'BK003', quantity: 2000, type: 'IN', reason: 'Initial Stock Ingestion' },
      { sku: 'CM004', quantity: 20, type: 'IN', reason: 'Initial Stock Ingestion' }
    ];

    for (const m of movements) {
      const productId = seededProducts[m.sku];
      const warehouseUserId = seededUsers['WAREHOUSE'];
      await client.query(
        `INSERT INTO stock_movements (product_id, quantity, movement_type, reason, created_by) 
         VALUES ($1, $2, $3, $4, $5)`,
        [productId, m.quantity, m.type, m.reason, warehouseUserId]
      );
    }
    console.log('Stock movements seeded.');

    await client.query('COMMIT');
    console.log('Database seeded successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error during seeding:', err);
    process.exit(1);
  } finally {
    client.release();
  }
}

// Run if called directly
if (require.main === module) {
  seed().then(() => process.exit(0));
}
