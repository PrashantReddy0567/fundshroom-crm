const { Client } = require('pg');

const url = 'postgresql://neondb_owner:npg_CQxL7hytg2uD@ep-crimson-poetry-ayozqgpo.c-5.us-east-2.aws.neon.tech/neondb?sslmode=require';

async function test() {
  console.log('Connecting to database...');
  const client = new Client({ 
    connectionString: url,
    ssl: { rejectUnauthorized: false }
  });
  try {
    await client.connect();
    console.log('Connection successful!');
    
    // Check tables
    const tablesRes = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    console.log('Tables found:', tablesRes.rows.map(r => r.tablename));
    
    if (tablesRes.rows.some(r => r.tablename === 'users')) {
      const usersRes = await client.query("SELECT id, name, email, role FROM users");
      console.log('Users in database:', usersRes.rows);
    } else {
      console.log('WARNING: "users" table not found!');
    }
  } catch (err) {
    console.error('Error connecting or querying database:', err);
  } finally {
    await client.end();
  }
}

test();
