import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  Package,
  History,
  FileSpreadsheet,
  LogOut,
  Plus,
  Edit,
  Search,
  AlertTriangle,
  TrendingUp,
  FileText,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  UserCheck
} from 'lucide-react';

const API_BASE = '/api';

// Types
interface User {
  id: number;
  name: string;
  email: string;
  role: 'ADMIN' | 'SALES' | 'WAREHOUSE' | 'ACCOUNTS';
}

interface Customer {
  id: number;
  name: string;
  mobile: string;
  email: string;
  business_name: string;
  gst_number: string | null;
  customer_type: 'Retail' | 'Wholesale' | 'Distributor';
  address: string;
  status: 'Lead' | 'Active' | 'Inactive';
  follow_up_date: string | null;
  notes: string | null;
}

interface Product {
  id: number;
  name: string;
  sku: string;
  category: string;
  unit_price: number;
  current_stock: number;
  min_stock_alert: number;
  warehouse_location: string;
}

interface StockMovement {
  id: number;
  product_id: number;
  product_name: string;
  product_sku: string;
  quantity: number;
  movement_type: 'IN' | 'OUT';
  reason: string;
  user_name: string | null;
  created_at: string;
}

interface ChallanItem {
  id: number;
  product_id: number | null;
  product_name: string;
  sku: string;
  unit_price: number;
  quantity: number;
  warehouse_location?: string;
}

interface Challan {
  id: number;
  challan_number: string;
  customer_id: number;
  customer_name: string;
  customer_business: string;
  customer_email?: string;
  customer_mobile?: string;
  customer_address?: string;
  total_quantity: number;
  status: 'Draft' | 'Confirmed' | 'Cancelled';
  creator_name: string | null;
  created_at: string;
  items?: ChallanItem[];
}

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('erp_token'));
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');

  // Login states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Global Alert/Message states
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Pagination & Filtering state
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerPage, setCustomerPage] = useState(1);
  const [customerTotalPages, setCustomerTotalPages] = useState(1);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState('');
  const [customerTypeFilter, setCustomerTypeFilter] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [productPage, setProductPage] = useState(1);
  const [productTotalPages, setProductTotalPages] = useState(1);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('');

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementPage, setMovementPage] = useState(1);
  const [movementTotalPages, setMovementTotalPages] = useState(1);

  const [challans, setChallans] = useState<Challan[]>([]);
  const [challanPage, setChallanPage] = useState(1);
  const [challanTotalPages, setChallanTotalPages] = useState(1);

  // Stats / Dashboard Info
  const [totalCustomersCount, setTotalCustomersCount] = useState(0);
  const [totalProductsCount, setTotalProductsCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [totalChallansCount, setTotalChallansCount] = useState(0);
  const [recentLowStock, setRecentLowStock] = useState<Product[]>([]);
  const [recentMovements, setRecentMovements] = useState<StockMovement[]>([]);

  // Modals visibility
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [customerForm, setCustomerForm] = useState({
    name: '',
    mobile: '',
    email: '',
    business_name: '',
    gst_number: '',
    customer_type: 'Retail',
    address: '',
    status: 'Lead',
    follow_up_date: '',
    notes: ''
  });

  const [isCustomerDetailOpen, setIsCustomerDetailOpen] = useState(false);
  const [selectedCustomerDetail, setSelectedCustomerDetail] = useState<Customer | null>(null);
  const [newFollowUpNote, setNewFollowUpNote] = useState('');

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    category: '',
    unit_price: '',
    current_stock: '0',
    min_stock_alert: '10',
    warehouse_location: ''
  });

  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [movementForm, setMovementForm] = useState({
    product_id: '',
    quantity: '',
    movement_type: 'IN',
    reason: ''
  });

  const [isChallanModalOpen, setIsChallanModalOpen] = useState(false);
  const [challanForm, setChallanForm] = useState({
    customer_id: '',
    status: 'Draft',
    items: [{ product_id: '', quantity: 1 }]
  });

  const [isChallanDetailOpen, setIsChallanDetailOpen] = useState(false);
  const [selectedChallanDetail, setSelectedChallanDetail] = useState<Challan | null>(null);

  // Auto-dismiss alert logs
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  useEffect(() => {
    if (errorMsg) {
      const timer = setTimeout(() => setErrorMsg(''), 6000);
      return () => clearTimeout(timer);
    }
  }, [errorMsg]);

  // Auth bootstrap
  useEffect(() => {
    if (token) {
      fetchUserInfo();
    } else {
      setUser(null);
    }
  }, [token]);

  // Load active tab data
  useEffect(() => {
    if (!user) return;
    if (activeTab === 'dashboard') {
      fetchDashboardStats();
    } else if (activeTab === 'customers') {
      fetchCustomers();
    } else if (activeTab === 'products') {
      fetchProducts();
    } else if (activeTab === 'inventory') {
      fetchMovements();
    } else if (activeTab === 'challans') {
      fetchChallans();
    }
  }, [
    activeTab,
    user,
    customerPage,
    customerSearch,
    customerStatusFilter,
    customerTypeFilter,
    productPage,
    productSearch,
    productCategoryFilter,
    movementPage,
    challanPage
  ]);

  const fetchUserInfo = async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      const data = await res.json();
      if (data.success) {
        setUser(data.user);
      } else {
        handleLogout();
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
      handleLogout();
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        localStorage.setItem('erp_token', data.token);
        setToken(data.token);
        setUser(data.user);
        setActiveTab('dashboard');
      } else {
        setLoginError(data.message || 'Login failed');
      }
    } catch (err) {
      setLoginError('Server unreachable. Please check backend connection.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleQuickLogin = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  const handleLogout = () => {
    localStorage.removeItem('erp_token');
    setToken(null);
    setUser(null);
    setActiveTab('dashboard');
    setEmail('');
    setPassword('');
  };

  // REST calls with default header
  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  });

  const fetchDashboardStats = async () => {
    try {
      // Fetch numbers from actual API responses
      const cRes = await fetch(`${API_BASE}/customers?limit=1`, { headers: getHeaders() });
      const cData = await cRes.json();
      if (cData.success) setTotalCustomersCount(cData.pagination.totalItems);

      const pRes = await fetch(`${API_BASE}/products?limit=1`, { headers: getHeaders() });
      const pData = await pRes.json();
      if (pData.success) setTotalProductsCount(pData.pagination.totalItems);

      const pLowRes = await fetch(`${API_BASE}/products?limit=5&lowStock=true`, { headers: getHeaders() });
      const pLowData = await pLowRes.json();
      if (pLowData.success) {
        setLowStockCount(pLowData.pagination.totalItems);
        setRecentLowStock(pLowData.data);
      }

      const chRes = await fetch(`${API_BASE}/challans?limit=1`, { headers: getHeaders() });
      const chData = await chRes.json();
      if (chData.success) setTotalChallansCount(chData.pagination.totalItems);

      const movRes = await fetch(`${API_BASE}/inventory/movements?limit=5`, { headers: getHeaders() });
      const movData = await movRes.json();
      if (movData.success) setRecentMovements(movData.data);

    } catch (err) {
      console.error('Stats loading error:', err);
    }
  };

  const fetchCustomers = async () => {
    try {
      const url = `${API_BASE}/customers?page=${customerPage}&limit=10&search=${encodeURIComponent(customerSearch)}&status=${customerStatusFilter}&type=${customerTypeFilter}`;
      const res = await fetch(url, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        setCustomers(data.data);
        setCustomerTotalPages(data.pagination.totalPages);
      }
    } catch (err) {
      setErrorMsg('Failed to fetch customers');
    }
  };

  const fetchProducts = async () => {
    try {
      const url = `${API_BASE}/products?page=${productPage}&limit=10&search=${encodeURIComponent(productSearch)}&category=${productCategoryFilter}`;
      const res = await fetch(url, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        setProducts(data.data);
        setProductTotalPages(data.pagination.totalPages);
      }
    } catch (err) {
      setErrorMsg('Failed to fetch products');
    }
  };

  const fetchMovements = async () => {
    try {
      const res = await fetch(`${API_BASE}/inventory/movements?page=${movementPage}&limit=10`, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        setMovements(data.data);
        setMovementTotalPages(data.pagination.totalPages);
      }
    } catch (err) {
      setErrorMsg('Failed to fetch movements');
    }
  };

  const fetchChallans = async () => {
    try {
      const res = await fetch(`${API_BASE}/challans?page=${challanPage}&limit=10`, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        setChallans(data.data);
        setChallanTotalPages(data.pagination.totalPages);
      }
    } catch (err) {
      setErrorMsg('Failed to fetch challans');
    }
  };

  // Customers CRM Modals / Form Submit
  const handleOpenCustomerModal = (cust: Customer | null = null) => {
    if (cust) {
      setEditingCustomer(cust);
      setCustomerForm({
        name: cust.name,
        mobile: cust.mobile,
        email: cust.email,
        business_name: cust.business_name,
        gst_number: cust.gst_number || '',
        customer_type: cust.customer_type,
        address: cust.address,
        status: cust.status,
        follow_up_date: cust.follow_up_date ? cust.follow_up_date.split('T')[0] : '',
        notes: cust.notes || ''
      });
    } else {
      setEditingCustomer(null);
      setCustomerForm({
        name: '',
        mobile: '',
        email: '',
        business_name: '',
        gst_number: '',
        customer_type: 'Retail',
        address: '',
        status: 'Lead',
        follow_up_date: '',
        notes: ''
      });
    }
    setIsCustomerModalOpen(true);
  };

  const handleSubmitCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...customerForm,
      gst_number: customerForm.gst_number || null,
      follow_up_date: customerForm.follow_up_date || null
    };

    try {
      const url = editingCustomer ? `${API_BASE}/customers/${editingCustomer.id}` : `${API_BASE}/customers`;
      const method = editingCustomer ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Customer saved successfully');
        setIsCustomerModalOpen(false);
        fetchCustomers();
      } else {
        setErrorMsg(data.errors ? data.errors.join(', ') : (data.message || 'Customer validation error'));
      }
    } catch (err) {
      setErrorMsg('Network error. Unable to save customer.');
    }
  };

  const handleOpenCustomerDetails = async (cust: Customer) => {
    try {
      // Re-fetch details to get fresh note log
      const res = await fetch(`${API_BASE}/customers/${cust.id}`, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        setSelectedCustomerDetail(data.data);
        setIsCustomerDetailOpen(true);
      }
    } catch (err) {
      setErrorMsg('Failed to load customer notes');
    }
  };

  const handleAddFollowUpNote = async () => {
    if (!selectedCustomerDetail || !newFollowUpNote.trim()) return;

    try {
      const res = await fetch(`${API_BASE}/customers/${selectedCustomerDetail.id}/notes`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ note: newFollowUpNote })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg('Note added successfully');
        setSelectedCustomerDetail({
          ...selectedCustomerDetail,
          notes: data.notes
        });
        setNewFollowUpNote('');
        fetchCustomers(); // Refresh list as notes changed
      } else {
        setErrorMsg(data.message || 'Note error');
      }
    } catch (err) {
      setErrorMsg('Network error adding note');
    }
  };

  // Products Modals / Form Submit
  const handleOpenProductModal = (prod: Product | null = null) => {
    if (prod) {
      setEditingProduct(prod);
      setProductForm({
        name: prod.name,
        sku: prod.sku,
        category: prod.category,
        unit_price: prod.unit_price.toString(),
        current_stock: prod.current_stock.toString(),
        min_stock_alert: prod.min_stock_alert.toString(),
        warehouse_location: prod.warehouse_location
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        name: '',
        sku: '',
        category: '',
        unit_price: '',
        current_stock: '0',
        min_stock_alert: '10',
        warehouse_location: ''
      });
    }
    setIsProductModalOpen(true);
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...productForm,
      unit_price: parseFloat(productForm.unit_price),
      current_stock: parseInt(productForm.current_stock),
      min_stock_alert: parseInt(productForm.min_stock_alert)
    };

    try {
      const url = editingProduct ? `${API_BASE}/products/${editingProduct.id}` : `${API_BASE}/products`;
      const method = editingProduct ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Product saved successfully');
        setIsProductModalOpen(false);
        fetchProducts();
      } else {
        setErrorMsg(data.errors ? data.errors.join(', ') : (data.message || 'Product validation error'));
      }
    } catch (err) {
      setErrorMsg('Network error. Unable to save product.');
    }
  };

  // Stock Movement Modal / Submit
  const handleOpenMovementModal = () => {
    // pre-fetch products if empty
    if (products.length === 0) {
      fetch(`${API_BASE}/products?limit=100`, { headers: getHeaders() })
        .then(res => res.json())
        .then(data => {
          if (data.success) setProducts(data.data);
        });
    }
    setMovementForm({
      product_id: '',
      quantity: '',
      movement_type: 'IN',
      reason: ''
    });
    setIsMovementModalOpen(true);
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      product_id: parseInt(movementForm.product_id),
      quantity: parseInt(movementForm.quantity),
      movement_type: movementForm.movement_type,
      reason: movementForm.reason
    };

    try {
      const res = await fetch(`${API_BASE}/inventory/movements`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Stock movement logged successfully');
        setIsMovementModalOpen(false);
        fetchMovements();
      } else {
        setErrorMsg(data.message || 'Movement validation error');
      }
    } catch (err) {
      setErrorMsg('Network error logging movement');
    }
  };

  // Challans wizard actions
  const handleOpenChallanModal = async () => {
    // Pre-fetch all products & customers to fill dropdowns
    try {
      const cRes = await fetch(`${API_BASE}/customers?limit=100`, { headers: getHeaders() });
      const cData = await cRes.json();
      
      const pRes = await fetch(`${API_BASE}/products?limit=100`, { headers: getHeaders() });
      const pData = await pRes.json();

      if (cData.success && pData.success) {
        setCustomers(cData.data);
        setProducts(pData.data);
      }
    } catch (err) {
      console.error(err);
    }

    setChallanForm({
      customer_id: '',
      status: 'Draft',
      items: [{ product_id: '', quantity: 1 }]
    });
    setIsChallanModalOpen(true);
  };

  const handleAddChallanItemRow = () => {
    setChallanForm({
      ...challanForm,
      items: [...challanForm.items, { product_id: '', quantity: 1 }]
    });
  };

  const handleRemoveChallanItemRow = (index: number) => {
    const updated = [...challanForm.items];
    updated.splice(index, 1);
    setChallanForm({ ...challanForm, items: updated });
  };

  const handleChallanItemChange = (index: number, field: string, val: string) => {
    const updated = [...challanForm.items];
    if (field === 'product_id') {
      updated[index].product_id = val;
    } else if (field === 'quantity') {
      updated[index].quantity = parseInt(val) || 0;
    }
    setChallanForm({ ...challanForm, items: updated });
  };

  const handleSubmitChallan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challanForm.customer_id) {
      setErrorMsg('Customer is required');
      return;
    }

    // Verify item rows
    for (const item of challanForm.items) {
      if (!item.product_id) {
        setErrorMsg('Please select a product for all items');
        return;
      }
      if (item.quantity <= 0) {
        setErrorMsg('Quantities must be greater than zero');
        return;
      }
    }

    try {
      const res = await fetch(`${API_BASE}/challans`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(challanForm)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Challan created successfully');
        setIsChallanModalOpen(false);
        fetchChallans();
      } else {
        setErrorMsg(data.message || 'Error creating challan');
      }
    } catch (err) {
      setErrorMsg('Network error. Unable to create challan.');
    }
  };

  const handleOpenChallanDetail = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/challans/${id}`, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        setSelectedChallanDetail(data.data);
        setIsChallanDetailOpen(true);
      }
    } catch (err) {
      setErrorMsg('Failed to fetch challan details');
    }
  };

  const handleConfirmChallan = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/challans/${id}/confirm`, {
        method: 'PUT',
        headers: getHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Challan confirmed, stock reduced.');
        setIsChallanDetailOpen(false);
        fetchChallans();
      } else {
        setErrorMsg(data.message || 'Error confirming challan');
      }
    } catch (err) {
      setErrorMsg('Network error. Unable to confirm challan.');
    }
  };

  const handleCancelChallan = async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}/challans/${id}/cancel`, {
        method: 'PUT',
        headers: getHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Challan cancelled, stock returned.');
        setIsChallanDetailOpen(false);
        fetchChallans();
      } else {
        setErrorMsg(data.message || 'Error cancelling challan');
      }
    } catch (err) {
      setErrorMsg('Network error. Unable to cancel challan.');
    }
  };

  const handlePrintInvoice = () => {
    if (!selectedChallanDetail) return;
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const itemsHtml = selectedChallanDetail.items?.map(item => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-family: sans-serif; font-size: 14px;">${item.sku}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-family: sans-serif; font-size: 14px; font-weight: bold;">${item.product_name}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-family: sans-serif; font-size: 14px;">₹${parseFloat(item.unit_price as any).toFixed(2)}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-family: sans-serif; font-size: 14px;">${item.quantity}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-family: sans-serif; font-size: 14px; text-align: right; font-weight: bold;">₹${(parseFloat(item.unit_price as any) * item.quantity).toFixed(2)}</td>
      </tr>
    `).join('') || '';

    const grandTotal = selectedChallanDetail.items?.reduce((acc, curr) => acc + (parseFloat(curr.unit_price as any) * curr.quantity), 0) || 0;

    printWindow.document.write(`
      <html>
        <head>
          <title>Invoice - ${selectedChallanDetail.challan_number}</title>
          <style>
            body { font-family: sans-serif; color: #0f172a; padding: 40px; margin: 0; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #4f46e5; padding-bottom: 20px; margin-bottom: 30px; }
            .logo { font-size: 24px; font-weight: bold; color: #4f46e5; }
            .title { font-size: 24px; font-weight: bold; text-transform: uppercase; color: #1e1b4b; }
            .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 40px; }
            .details-block { border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; font-size: 14px; line-height: 1.5; }
            .details-block h4 { margin: 0 0 10px 0; color: #4f46e5; text-transform: uppercase; font-size: 12px; letter-spacing: 0.05em; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th { padding: 12px 10px; background-color: #f8fafc; border-bottom: 1px solid #cbd5e1; font-size: 12px; font-weight: bold; text-transform: uppercase; text-align: left; }
            .total-box { display: flex; justify-content: flex-end; font-size: 16px; margin-top: 20px; }
            .total-row { display: flex; width: 300px; justify-content: space-between; padding: 8px 0; font-size: 14px; }
            .total-row-grand { border-top: 2px solid #4f46e5; padding-top: 12px; font-weight: bold; font-size: 18px; color: #4f46e5; }
            .footer { text-align: center; margin-top: 50px; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 20px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo">Fundshroom CRM</div>
              <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Operations & Sales Challan Invoice</div>
            </div>
            <div style="text-align: right;">
              <div class="title">INVOICE</div>
              <div style="font-weight: bold; margin-top: 6px;">No: ${selectedChallanDetail.challan_number}</div>
              <div style="font-size: 13px; color: #64748b;">Date: ${new Date(selectedChallanDetail.created_at).toLocaleDateString('en-IN')}</div>
            </div>
          </div>

          <div class="details-grid">
            <div class="details-block">
              <h4>Billed To (Customer)</h4>
              <strong>${selectedChallanDetail.customer_name}</strong><br>
              Business: ${selectedChallanDetail.customer_business}<br>
              Mobile: ${selectedChallanDetail.customer_mobile || '-'}<br>
              Email: ${selectedChallanDetail.customer_email || '-'}<br>
              Address: ${selectedChallanDetail.customer_address || '-'}
            </div>
            <div class="details-block">
              <h4>Metadata</h4>
              <strong>Status:</strong> ${selectedChallanDetail.status}<br>
              <strong>Generated By:</strong> ${selectedChallanDetail.creator_name || 'System'}<br>
              <strong>GSTIN:</strong> ${selectedChallanDetail.customer_business ? 'Pre-Snapshot' : '-'}<br>
              <strong>Type:</strong> Wholesale/Distribution Shipment
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product Name</th>
                <th>Unit Price</th>
                <th>Qty</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>

          <div style="display: flex; flex-direction: column; align-items: flex-end;">
            <div class="total-row">
              <span>Total Quantity:</span>
              <strong>${selectedChallanDetail.total_quantity}</strong>
            </div>
            <div class="total-row total-row-grand">
              <span>Grand Total:</span>
              <span>₹${grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <div class="footer">
            Thank you for your business. This is a computer-generated document requiring no physical signature.
          </div>

          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };


  // Helper formatting methods
  const formatCurrency = (val: number | string) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(num);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  // Render check
  if (!token || !user) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card">
          <div className="auth-header">
            <h1 className="auth-logo">Fundshroom CRM</h1>
            <p className="auth-subtitle">Mini ERP & CRM Operations System</p>
          </div>

          {loginError && <div className="error-alert">{loginError}</div>}

          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label>Email Address</label>
              <input
                type="email"
                className="form-control"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="e.g. admin@test.com"
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                className="form-control"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password"
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '12px' }}
              disabled={loginLoading}
            >
              {loginLoading ? 'Logging in...' : 'Sign In'}
            </button>
          </form>

          <div className="demo-credentials">
            <h4>Select Role for Rapid Demo Login:</h4>
            <div className="demo-grid">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleQuickLogin('admin@test.com', 'Admin@123')}
              >
                ADMIN
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleQuickLogin('sales@test.com', 'Sales@123')}
              >
                SALES
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleQuickLogin('warehouse@test.com', 'Warehouse@123')}
              >
                WAREHOUSE
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleQuickLogin('accounts@test.com', 'Accounts@123')}
              >
                ACCOUNTS
              </button>
            </div>
            <p style={{ marginTop: '8px', color: 'var(--text-secondary)', fontSize: '11px', textAlign: 'center' }}>
              Populates form. Press <strong>Sign In</strong> to enter.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Sidebar visibility flags based on Role
  const hasAccess = (allowed: string[]) => allowed.includes(user.role);

  return (
    <div className="app-container">
      {/* Sidebar navigation */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <TrendingUp size={24} />
            <span>Fundshroom CRM</span>
          </div>
        </div>

        <ul className="sidebar-menu">
          <li
            className={`menu-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </li>

          {hasAccess(['ADMIN', 'SALES', 'ACCOUNTS']) && (
            <li
              className={`menu-item ${activeTab === 'customers' ? 'active' : ''}`}
              onClick={() => {
                setCustomerPage(1);
                setActiveTab('customers');
              }}
            >
              <Users size={18} />
              <span>Customers CRM</span>
            </li>
          )}

          <li
            className={`menu-item ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => {
              setProductPage(1);
              setActiveTab('products');
            }}
          >
            <Package size={18} />
            <span>Products Inventory</span>
          </li>

          <li
            className={`menu-item ${activeTab === 'inventory' ? 'active' : ''}`}
            onClick={() => {
              setMovementPage(1);
              setActiveTab('inventory');
            }}
          >
            <History size={18} />
            <span>Stock History</span>
          </li>

          {hasAccess(['ADMIN', 'SALES', 'ACCOUNTS']) && (
            <li
              className={`menu-item ${activeTab === 'challans' ? 'active' : ''}`}
              onClick={() => {
                setChallanPage(1);
                setActiveTab('challans');
              }}
            >
              <FileSpreadsheet size={18} />
              <span>Sales Challans</span>
            </li>
          )}
        </ul>

        <div className="sidebar-footer">
          <div className="user-profile">
            <div className="user-avatar">{user.name.charAt(0)}</div>
            <div className="user-info">
              <span className="user-name">{user.name}</span>
              <span className="user-role">{user.role}</span>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Panel View */}
      <main className="main-content">
        <header className="top-bar">
          <h2 className="page-title">
            {activeTab === 'dashboard' && 'Dashboard Overview'}
            {activeTab === 'customers' && 'Customer CRM'}
            {activeTab === 'products' && 'Product Directory'}
            {activeTab === 'inventory' && 'Stock Movement Logs'}
            {activeTab === 'challans' && 'Sales Challans Registry'}
          </h2>
          <div>
            <span className="pill pill-active" style={{ marginRight: '8px' }}>
              <UserCheck size={12} style={{ marginRight: '4px' }} />
              {user.role} Role
            </span>
          </div>
        </header>

        <div className="view-container">
          {successMsg && <div className="success-alert">{successMsg}</div>}
          {errorMsg && <div className="error-alert">{errorMsg}</div>}

          {/* VIEW: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div>
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(79, 70, 229, 0.15)', color: '#818cf8' }}>
                    <Users size={24} />
                  </div>
                  <div className="stat-details">
                    <span className="stat-value">{totalCustomersCount}</span>
                    <span className="stat-label">Total Customers</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(6, 182, 212, 0.15)', color: '#22d3ee' }}>
                    <Package size={24} />
                  </div>
                  <div className="stat-details">
                    <span className="stat-value">{totalProductsCount}</span>
                    <span className="stat-label">Total SKUs</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon-wrapper" style={{ backgroundColor: lowStockCount > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)', color: lowStockCount > 0 ? '#f87171' : '#34d399' }}>
                    <AlertTriangle size={24} />
                  </div>
                  <div className="stat-details">
                    <span className="stat-value">{lowStockCount}</span>
                    <span className="stat-label">Low Stock Alerts</span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24' }}>
                    <FileSpreadsheet size={24} />
                  </div>
                  <div className="stat-details">
                    <span className="stat-value">{totalChallansCount}</span>
                    <span className="stat-label">Sales Challans</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
                {/* Panel 1: Low stock alert */}
                <div className="panel">
                  <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle className="text-danger" size={18} />
                    <span>Critical Low Stock Warnings</span>
                  </h3>
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>SKU</th>
                          <th>Stock Level</th>
                          <th>Min Threshold</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentLowStock.length === 0 ? (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>All products stock levels healthy!</td>
                          </tr>
                        ) : (
                          recentLowStock.map(p => (
                            <tr key={p.id}>
                              <td>{p.name}</td>
                              <td><code style={{ color: '#818cf8' }}>{p.sku}</code></td>
                              <td className="text-danger" style={{ fontWeight: 600 }}>{p.current_stock}</td>
                              <td>{p.min_stock_alert}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Panel 2: Recent stock actions */}
                <div className="panel">
                  <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <History className="text-info" size={18} />
                    <span>Recent Inventory Logs</span>
                  </h3>
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Qty</th>
                          <th>Type</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentMovements.length === 0 ? (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No movements recorded yet.</td>
                          </tr>
                        ) : (
                          recentMovements.map(m => (
                            <tr key={m.id}>
                              <td><code style={{ color: '#818cf8' }}>{m.product_sku}</code></td>
                              <td style={{ fontWeight: 600 }}>{m.quantity}</td>
                              <td>
                                <span className={`pill ${m.movement_type === 'IN' ? 'pill-in' : 'pill-out'}`}>
                                  {m.movement_type}
                                </span>
                              </td>
                              <td style={{ fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '150px' }}>
                                {m.reason}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: CUSTOMERS CRM */}
          {activeTab === 'customers' && hasAccess(['ADMIN', 'SALES', 'ACCOUNTS']) && (
            <div className="panel">
              <div className="panel-header">
                <div className="panel-filters">
                  <div style={{ position: 'relative' }}>
                    <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      className="form-control"
                      style={{ paddingLeft: '36px', width: '220px' }}
                      placeholder="Search Customer..."
                      value={customerSearch}
                      onChange={e => {
                        setCustomerSearch(e.target.value);
                        setCustomerPage(1);
                      }}
                    />
                  </div>

                  <select
                    className="form-control"
                    value={customerStatusFilter}
                    onChange={e => {
                      setCustomerStatusFilter(e.target.value);
                      setCustomerPage(1);
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="Lead">Lead</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>

                  <select
                    className="form-control"
                    value={customerTypeFilter}
                    onChange={e => {
                      setCustomerTypeFilter(e.target.value);
                      setCustomerPage(1);
                    }}
                  >
                    <option value="">All Types</option>
                    <option value="Retail">Retail</option>
                    <option value="Wholesale">Wholesale</option>
                    <option value="Distributor">Distributor</option>
                  </select>
                </div>

                {hasAccess(['ADMIN', 'SALES']) && (
                  <button className="btn btn-primary" onClick={() => handleOpenCustomerModal()}>
                    <Plus size={16} />
                    <span>Add Customer</span>
                  </button>
                )}
              </div>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Business Name</th>
                      <th>Mobile</th>
                      <th>Email</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Follow Up</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No customers found matching the search.</td>
                      </tr>
                    ) : (
                      customers.map(c => (
                        <tr key={c.id}>
                          <td style={{ fontWeight: 600 }}>{c.name}</td>
                          <td>{c.business_name}</td>
                          <td>{c.mobile}</td>
                          <td>{c.email}</td>
                          <td>{c.customer_type}</td>
                          <td>
                            <span className={`pill ${c.status === 'Active' ? 'pill-active' : c.status === 'Lead' ? 'pill-lead' : 'pill-inactive'}`}>
                              {c.status}
                            </span>
                          </td>
                          <td>{formatDate(c.follow_up_date)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '8px' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleOpenCustomerDetails(c)}
                                title="View details and add follow-up notes"
                              >
                                <FileText size={14} />
                                <span>Notes</span>
                              </button>
                              {hasAccess(['ADMIN', 'SALES']) && (
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleOpenCustomerModal(c)}
                                >
                                  <Edit size={14} />
                                  <span>Edit</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination controls */}
              <div className="pagination-controls">
                <span className="pagination-text">
                  Page {customerPage} of {customerTotalPages}
                </span>
                <div className="pagination-btns">
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={customerPage === 1}
                    onClick={() => setCustomerPage(prev => Math.max(prev - 1, 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={customerPage === customerTotalPages}
                    onClick={() => setCustomerPage(prev => Math.min(prev + 1, customerTotalPages))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: PRODUCTS */}
          {activeTab === 'products' && (
            <div className="panel">
              <div className="panel-header">
                <div className="panel-filters">
                  <div style={{ position: 'relative' }}>
                    <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      className="form-control"
                      style={{ paddingLeft: '36px', width: '220px' }}
                      placeholder="Search SKU/Name..."
                      value={productSearch}
                      onChange={e => {
                        setProductSearch(e.target.value);
                        setProductPage(1);
                      }}
                    />
                  </div>

                  <select
                    className="form-control"
                    value={productCategoryFilter}
                    onChange={e => {
                      setProductCategoryFilter(e.target.value);
                      setProductPage(1);
                    }}
                  >
                    <option value="">All Categories</option>
                    <option value="Construction">Construction</option>
                    <option value="Chemical">Chemical</option>
                    <option value="Equipment">Equipment</option>
                  </select>
                </div>

                {hasAccess(['ADMIN', 'WAREHOUSE']) && (
                  <button className="btn btn-primary" onClick={() => handleOpenProductModal()}>
                    <Plus size={16} />
                    <span>Add Product</span>
                  </button>
                )}
              </div>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Product Name</th>
                      <th>Category</th>
                      <th>Unit Price</th>
                      <th>Stock Level</th>
                      <th>Min Alert Qty</th>
                      <th>Warehouse Location</th>
                      {hasAccess(['ADMIN', 'WAREHOUSE']) && <th style={{ textAlign: 'right' }}>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan={hasAccess(['ADMIN', 'WAREHOUSE']) ? 8 : 7} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No products found.</td>
                      </tr>
                    ) : (
                      products.map(p => {
                        const isLowStock = p.current_stock <= p.min_stock_alert;
                        return (
                          <tr key={p.id}>
                            <td><code style={{ color: '#818cf8', fontWeight: 600 }}>{p.sku}</code></td>
                            <td style={{ fontWeight: 600 }}>{p.name}</td>
                            <td>{p.category}</td>
                            <td>{formatCurrency(p.unit_price)}</td>
                            <td className={isLowStock ? 'text-danger' : 'text-success'} style={{ fontWeight: 600 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                {p.current_stock}
                                {isLowStock && <span title="Stock below alert threshold"><AlertTriangle size={14} /></span>}
                              </span>
                            </td>
                            <td>{p.min_stock_alert}</td>
                            <td>{p.warehouse_location}</td>
                            {hasAccess(['ADMIN', 'WAREHOUSE']) && (
                              <td style={{ textAlign: 'right' }}>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleOpenProductModal(p)}
                                >
                                  <Edit size={14} />
                                  <span>Edit</span>
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination controls */}
              <div className="pagination-controls">
                <span className="pagination-text">
                  Page {productPage} of {productTotalPages}
                </span>
                <div className="pagination-btns">
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={productPage === 1}
                    onClick={() => setProductPage(prev => Math.max(prev - 1, 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={productPage === productTotalPages}
                    onClick={() => setProductPage(prev => Math.min(prev + 1, productTotalPages))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: STOCK HISTORY */}
          {activeTab === 'inventory' && (
            <div className="panel">
              <div className="panel-header">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <History className="text-info" size={20} />
                  <span>Audit Trail — Stock Movement Logs</span>
                </h3>

                {hasAccess(['ADMIN', 'WAREHOUSE']) && (
                  <button className="btn btn-primary" onClick={handleOpenMovementModal}>
                    <Plus size={16} />
                    <span>Log Manual Movement</span>
                  </button>
                )}
              </div>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Qty Changed</th>
                      <th>Movement Type</th>
                      <th>Reason</th>
                      <th>Created By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No movements recorded.</td>
                      </tr>
                    ) : (
                      movements.map(m => (
                        <tr key={m.id}>
                          <td>{new Date(m.created_at).toLocaleString('en-IN')}</td>
                          <td style={{ fontWeight: 600 }}>{m.product_name}</td>
                          <td><code style={{ color: '#818cf8' }}>{m.product_sku}</code></td>
                          <td style={{ fontWeight: 600 }}>{m.quantity}</td>
                          <td>
                            <span className={`pill ${m.movement_type === 'IN' ? 'pill-in' : 'pill-out'}`}>
                              {m.movement_type}
                            </span>
                          </td>
                          <td>{m.reason}</td>
                          <td>{m.user_name || 'System'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination controls */}
              <div className="pagination-controls">
                <span className="pagination-text">
                  Page {movementPage} of {movementTotalPages}
                </span>
                <div className="pagination-btns">
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={movementPage === 1}
                    onClick={() => setMovementPage(prev => Math.max(prev - 1, 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={movementPage === movementTotalPages}
                    onClick={() => setMovementPage(prev => Math.min(prev + 1, movementTotalPages))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: SALES CHALLANS */}
          {activeTab === 'challans' && hasAccess(['ADMIN', 'SALES', 'ACCOUNTS']) && (
            <div className="panel">
              <div className="panel-header">
                <h3>Sales Challans History</h3>

                {hasAccess(['ADMIN', 'SALES']) && (
                  <button className="btn btn-primary" onClick={handleOpenChallanModal}>
                    <Plus size={16} />
                    <span>Create Challan</span>
                  </button>
                )}
              </div>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Challan No</th>
                      <th>Customer</th>
                      <th>Business</th>
                      <th>Total Qty</th>
                      <th>Status</th>
                      <th>Created By</th>
                      <th>Created Date</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {challans.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>No challans created yet.</td>
                      </tr>
                    ) : (
                      challans.map(ch => (
                        <tr key={ch.id}>
                          <td><code style={{ fontWeight: 600, color: '#818cf8' }}>{ch.challan_number}</code></td>
                          <td style={{ fontWeight: 600 }}>{ch.customer_name}</td>
                          <td>{ch.customer_business}</td>
                          <td>{ch.total_quantity}</td>
                          <td>
                            <span className={`pill ${ch.status === 'Confirmed' ? 'pill-confirmed' : ch.status === 'Draft' ? 'pill-draft' : 'pill-cancelled'}`}>
                              {ch.status}
                            </span>
                          </td>
                          <td>{ch.creator_name}</td>
                          <td>{formatDate(ch.created_at)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleOpenChallanDetail(ch.id)}
                            >
                              <FileText size={14} />
                              <span>View details</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination controls */}
              <div className="pagination-controls">
                <span className="pagination-text">
                  Page {challanPage} of {challanTotalPages}
                </span>
                <div className="pagination-btns">
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={challanPage === 1}
                    onClick={() => setChallanPage(prev => Math.max(prev - 1, 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={challanPage === challanTotalPages}
                    onClick={() => setChallanPage(prev => Math.min(prev + 1, challanTotalPages))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* MODAL: ADD/EDIT CUSTOMER */}
      {isCustomerModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">{editingCustomer ? 'Edit Customer' : 'Add Customer'}</h3>
              <button className="modal-close" onClick={() => setIsCustomerModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitCustomer}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group">
                    <label>Customer Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={customerForm.name}
                      onChange={e => setCustomerForm({ ...customerForm, name: e.target.value })}
                      placeholder="e.g. Acme Traders"
                    />
                  </div>

                  <div className="form-group">
                    <label>Business Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={customerForm.business_name}
                      onChange={e => setCustomerForm({ ...customerForm, business_name: e.target.value })}
                      placeholder="e.g. Acme Business Inc."
                    />
                  </div>

                  <div className="form-group">
                    <label>Mobile Number *</label>
                    <input
                      type="tel"
                      className="form-control"
                      required
                      value={customerForm.mobile}
                      onChange={e => setCustomerForm({ ...customerForm, mobile: e.target.value })}
                      placeholder="e.g. 9876543210"
                    />
                  </div>

                  <div className="form-group">
                    <label>Email Address *</label>
                    <input
                      type="email"
                      className="form-control"
                      required
                      value={customerForm.email}
                      onChange={e => setCustomerForm({ ...customerForm, email: e.target.value })}
                      placeholder="e.g. contact@acme.com"
                    />
                  </div>

                  <div className="form-group">
                    <label>GST Number (Optional)</label>
                    <input
                      type="text"
                      className="form-control"
                      value={customerForm.gst_number}
                      onChange={e => setCustomerForm({ ...customerForm, gst_number: e.target.value })}
                      placeholder="e.g. 27AAAAA1111A1Z1"
                    />
                  </div>

                  <div className="form-group">
                    <label>Customer Type *</label>
                    <select
                      className="form-control"
                      value={customerForm.customer_type}
                      onChange={e => setCustomerForm({ ...customerForm, customer_type: e.target.value })}
                    >
                      <option value="Retail">Retail</option>
                      <option value="Wholesale">Wholesale</option>
                      <option value="Distributor">Distributor</option>
                    </select>
                  </div>

                  <div className="form-group col-span-2">
                    <label>Address *</label>
                    <textarea
                      className="form-control"
                      rows={2}
                      required
                      value={customerForm.address}
                      onChange={e => setCustomerForm({ ...customerForm, address: e.target.value })}
                      placeholder="Full delivery/billing address"
                    />
                  </div>

                  <div className="form-group">
                    <label>Status *</label>
                    <select
                      className="form-control"
                      value={customerForm.status}
                      onChange={e => setCustomerForm({ ...customerForm, status: e.target.value })}
                    >
                      <option value="Lead">Lead</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Next Follow-Up Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={customerForm.follow_up_date}
                      onChange={e => setCustomerForm({ ...customerForm, follow_up_date: e.target.value })}
                    />
                  </div>

                  {!editingCustomer && (
                    <div className="form-group col-span-2">
                      <label>Notes / Conversation log</label>
                      <textarea
                        className="form-control"
                        rows={2}
                        value={customerForm.notes}
                        onChange={e => setCustomerForm({ ...customerForm, notes: e.target.value })}
                        placeholder="Add details of first conversation or setup notes"
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsCustomerModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingCustomer ? 'Update' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CUSTOMER NOTES LOG VIEW & ADD */}
      {isCustomerDetailOpen && selectedCustomerDetail && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '650px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Follow-up Log: {selectedCustomerDetail.name}</h3>
              <button className="modal-close" onClick={() => setIsCustomerDetailOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px', fontSize: '14px', backgroundColor: 'rgba(255,255,255,0.01)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div><strong>Business:</strong> {selectedCustomerDetail.business_name}</div>
                <div><strong>Type:</strong> {selectedCustomerDetail.customer_type}</div>
                <div><strong>Mobile:</strong> {selectedCustomerDetail.mobile}</div>
                <div><strong>Email:</strong> {selectedCustomerDetail.email}</div>
                <div className="col-span-2"><strong>Address:</strong> {selectedCustomerDetail.address}</div>
                {selectedCustomerDetail.gst_number && <div className="col-span-2"><strong>GSTIN:</strong> {selectedCustomerDetail.gst_number}</div>}
              </div>

              <h4 style={{ marginBottom: '8px' }}>Log New Conversation Note:</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '24px' }}>
                <textarea
                  className="form-control"
                  rows={3}
                  placeholder="e.g. Customer requested price sheet for steel rods. Called to follow-up on sample blocks."
                  value={newFollowUpNote}
                  onChange={e => setNewFollowUpNote(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ alignSelf: 'flex-end' }}
                  onClick={handleAddFollowUpNote}
                  disabled={!newFollowUpNote.trim()}
                >
                  <Plus size={16} />
                  <span>Append Note</span>
                </button>
              </div>

              <h4 style={{ marginBottom: '8px' }}>History Timeline:</h4>
              <div className="notes-container">
                {selectedCustomerDetail.notes ? (
                  selectedCustomerDetail.notes.split('-------------------\n').map((n, i) => (
                    <div key={i} className="note-item">
                      {n}
                    </div>
                  ))
                ) : (
                  <div style={{ color: 'var(--text-secondary)', padding: '12px', textAlign: 'center' }}>
                    No historical follow-up logs recorded.
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setIsCustomerDetailOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD/EDIT PRODUCT */}
      {isProductModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">{editingProduct ? 'Edit Product details' : 'Add Product'}</h3>
              <button className="modal-close" onClick={() => setIsProductModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitProduct}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group">
                    <label>Product Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={productForm.name}
                      onChange={e => setProductForm({ ...productForm, name: e.target.value })}
                      placeholder="e.g. Steel Rod 10mm"
                    />
                  </div>

                  <div className="form-group">
                    <label>SKU/Code *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      disabled={!!editingProduct} // Cannot change SKU once defined
                      value={productForm.sku}
                      onChange={e => setProductForm({ ...productForm, sku: e.target.value })}
                      placeholder="e.g. SR-10MM"
                    />
                  </div>

                  <div className="form-group">
                    <label>Category *</label>
                    <select
                      className="form-control"
                      value={productForm.category}
                      onChange={e => setProductForm({ ...productForm, category: e.target.value })}
                    >
                      <option value="">Select Category</option>
                      <option value="Construction">Construction</option>
                      <option value="Chemical">Chemical</option>
                      <option value="Equipment">Equipment</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Unit Price (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      required
                      value={productForm.unit_price}
                      onChange={e => setProductForm({ ...productForm, unit_price: e.target.value })}
                      placeholder="Price per unit"
                    />
                  </div>

                  <div className="form-group">
                    <label>Initial Stock (Current) *</label>
                    <input
                      type="number"
                      className="form-control"
                      required
                      disabled={!!editingProduct} // Require logging a Stock Movement to modify stock of existing product
                      value={productForm.current_stock}
                      onChange={e => setProductForm({ ...productForm, current_stock: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Minimum Stock Alert Qty *</label>
                    <input
                      type="number"
                      className="form-control"
                      required
                      value={productForm.min_stock_alert}
                      onChange={e => setProductForm({ ...productForm, min_stock_alert: e.target.value })}
                    />
                  </div>

                  <div className="form-group col-span-2">
                    <label>Warehouse Storage Location *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={productForm.warehouse_location}
                      onChange={e => setProductForm({ ...productForm, warehouse_location: e.target.value })}
                      placeholder="e.g. Row C, Bin 4, Main Warehouse"
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsProductModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingProduct ? 'Update Product' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANUAL STOCK MOVEMENT LOG */}
      {isMovementModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Log Stock Movement (Adjustment)</h3>
              <button className="modal-close" onClick={() => setIsMovementModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitMovement}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Select Product *</label>
                  <select
                    className="form-control"
                    required
                    value={movementForm.product_id}
                    onChange={e => setMovementForm({ ...movementForm, product_id: e.target.value })}
                  >
                    <option value="">Select SKU / Product</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.sku} - {p.name} (Stock: {p.current_stock})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label>Quantity *</label>
                    <input
                      type="number"
                      className="form-control"
                      required
                      min="1"
                      value={movementForm.quantity}
                      onChange={e => setMovementForm({ ...movementForm, quantity: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Movement Type *</label>
                    <select
                      className="form-control"
                      value={movementForm.movement_type}
                      onChange={e => setMovementForm({ ...movementForm, movement_type: e.target.value })}
                    >
                      <option value="IN">IN (Stock Arrival / Purchase / Add)</option>
                      <option value="OUT">OUT (Stock Deduction / Adjustment)</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Reason *</label>
                  <input
                    type="text"
                    className="form-control"
                    required
                    placeholder="e.g. Purchase Invoice #1024, Audit Adjustment"
                    value={movementForm.reason}
                    onChange={e => setMovementForm({ ...movementForm, reason: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsMovementModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Movement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE SALES CHALLAN */}
      {isChallanModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '650px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Create Sales Challan</h3>
              <button className="modal-close" onClick={() => setIsChallanModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitChallan}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Select Customer *</label>
                  <select
                    className="form-control"
                    required
                    value={challanForm.customer_id}
                    onChange={e => setChallanForm({ ...challanForm, customer_id: e.target.value })}
                  >
                    <option value="">Choose Customer...</option>
                    {customers.filter(c => c.status === 'Active').map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.business_name})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Challan Status *</label>
                  <select
                    className="form-control"
                    value={challanForm.status}
                    onChange={e => setChallanForm({ ...challanForm, status: e.target.value })}
                  >
                    <option value="Draft">Draft (Does not reduce inventory yet)</option>
                    <option value="Confirmed">Confirmed (Immediately reduces inventory)</option>
                  </select>
                </div>

                <div style={{ marginTop: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <strong>Line Items / Products *</strong>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleAddChallanItemRow}
                    >
                      <Plus size={14} />
                      <span>Add Row</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {challanForm.items.map((item, idx) => {
                      const selectedProd = products.find(p => p.id === parseInt(item.product_id));
                      return (
                        <div key={idx} className="challan-builder-row">
                          <span className="row-index">{idx + 1}</span>
                          <select
                            className="form-control"
                            style={{ flexGrow: 1 }}
                            required
                            value={item.product_id}
                            onChange={e => handleChallanItemChange(idx, 'product_id', e.target.value)}
                          >
                            <option value="">Choose SKU / Product...</option>
                            {products.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.sku} - {p.name} (Stock: {p.current_stock})
                              </option>
                            ))}
                          </select>

                          <div style={{ width: '120px' }}>
                            <input
                              type="number"
                              className="form-control"
                              style={{ width: '100%' }}
                              required
                              min="1"
                              value={item.quantity}
                              onChange={e => handleChallanItemChange(idx, 'quantity', e.target.value)}
                              placeholder="Qty"
                            />
                          </div>

                          <div style={{ width: '100px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                            {selectedProd ? formatCurrency(selectedProd.unit_price * item.quantity) : '₹0.00'}
                          </div>

                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '8px', color: 'var(--danger)' }}
                            disabled={challanForm.items.length === 1}
                            onClick={() => handleRemoveChallanItemRow(idx)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsChallanModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Generate Challan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SALES CHALLAN DETAILS AND WORKFLOW ACTIONS */}
      {isChallanDetailOpen && selectedChallanDetail && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '700px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Challan Summary: {selectedChallanDetail.challan_number}</h3>
              <button className="modal-close" onClick={() => setIsChallanDetailOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {/* Status Header Block */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>CHALLAN STATUS</div>
                  <span className={`pill ${selectedChallanDetail.status === 'Confirmed' ? 'pill-confirmed' : selectedChallanDetail.status === 'Draft' ? 'pill-draft' : 'pill-cancelled'}`} style={{ fontSize: '14px', padding: '6px 12px', marginTop: '4px' }}>
                    {selectedChallanDetail.status}
                  </span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>CREATED BY</div>
                  <div style={{ fontWeight: 600, fontSize: '15px', marginTop: '4px' }}>{selectedChallanDetail.creator_name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{formatDate(selectedChallanDetail.created_at)}</div>
                </div>
              </div>

              {/* Customer Snapshot */}
              <div style={{ marginBottom: '24px' }}>
                <h4 style={{ marginBottom: '10px', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)' }}>Customer details Snapshot</h4>
                <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div><strong>Name:</strong> {selectedChallanDetail.customer_name}</div>
                  <div><strong>Business:</strong> {selectedChallanDetail.customer_business}</div>
                  <div><strong>Mobile:</strong> {selectedChallanDetail.customer_mobile || '-'}</div>
                  <div><strong>Email:</strong> {selectedChallanDetail.customer_email || '-'}</div>
                  <div className="col-span-2"><strong>Billing Address:</strong> {selectedChallanDetail.customer_address || '-'}</div>
                </div>
              </div>

              {/* Items Snapshot Table */}
              <div>
                <h4 style={{ marginBottom: '10px', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)' }}>Product Items snapshot</h4>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Product Name</th>
                        <th>Unit Price</th>
                        <th>Qty Ordered</th>
                        <th style={{ textAlign: 'right' }}>Line Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedChallanDetail.items?.map((item, idx) => (
                        <tr key={idx}>
                          <td><code style={{ color: '#818cf8' }}>{item.sku}</code></td>
                          <td style={{ fontWeight: 600 }}>{item.product_name}</td>
                          <td>{formatCurrency(item.unit_price)}</td>
                          <td>{item.quantity}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatCurrency(item.unit_price * item.quantity)}</td>
                        </tr>
                      ))}
                      {/* Subtotal / Total Summary row */}
                      <tr>
                        <td colSpan={3} style={{ border: 'none' }}></td>
                        <td style={{ fontWeight: 700, fontSize: '15px' }}>Total Qty:</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '15px' }}>{selectedChallanDetail.total_quantity}</td>
                      </tr>
                      <tr>
                        <td colSpan={3} style={{ border: 'none' }}></td>
                        <td style={{ fontWeight: 700, fontSize: '16px', color: 'var(--text-primary)' }}>Grand Total:</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '16px', color: '#818cf8' }}>
                          {formatCurrency(
                            selectedChallanDetail.items?.reduce((acc, curr) => acc + (curr.unit_price * curr.quantity), 0) || 0
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <div style={{ display: 'flex', gap: '8px', width: '100%', justifyContent: 'space-between' }}>
                <div>
                  {selectedChallanDetail.status === 'Draft' && hasAccess(['ADMIN', 'SALES']) && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleConfirmChallan(selectedChallanDetail.id)}
                    >
                      <Check size={16} />
                      <span>Confirm Challan (Reduce Stock)</span>
                    </button>
                  )}
                  {selectedChallanDetail.status === 'Confirmed' && hasAccess(['ADMIN', 'ACCOUNTS']) && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleCancelChallan(selectedChallanDetail.id)}
                    >
                      <X size={16} />
                      <span>Cancel Challan (Restore Stock)</span>
                    </button>
                  )}
                  {selectedChallanDetail.status === 'Confirmed' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handlePrintInvoice}
                      style={{ marginLeft: '8px' }}
                    >
                      <FileText size={16} />
                      <span>Download Invoice PDF</span>
                    </button>
                  )}
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => setIsChallanDetailOpen(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
