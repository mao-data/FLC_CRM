🚀 Freelancer Portal MVP – Firebase 資料庫 + 後端 Server 架構

## 1. 技術堆疊架構

### **Frontend (React)**
- React (JavaScript) – 前端框架
- React Router v6 – 路由管理
- Bootstrap 5 – CSS 框架，排版、卡片、表格、按鈕
- React Bootstrap / Bootstrap Icons – UI 組件庫
- Vite / CRA – 開發工具

### **Firebase Services (資料存儲)**
- **Firebase Auth** – 身份認證
- **Firestore** – 所有資料儲存 (專案、客戶、合約、發票)
- **Firebase Storage** – 所有檔案儲存 (PDF、圖片、文件)
- **Firebase Hosting** – 前端部署

### **Backend Server (Node.js/Express)**
- **Express.js** – RESTful API 框架
- **Firebase Admin SDK** – 操作 Firebase 服務
- **Stripe SDK** – 付費處理
- **JWT** – API 權限控制
- **Nodemailer** – Email 服務
- **Puppeteer** – PDF 生成
- **Multer** – 檔案上傳處理

### **部署架構**
- **Frontend**: Firebase Hosting
- **Backend**: Railway / Heroku / DigitalOcean
- **Database**: Firebase Firestore
- **File Storage**: Firebase Storage

## 2. 架構資料流設計

### **資料流向圖**
```
[Frontend React] ←→ [Firebase Auth] (認證)
      ↓
[Frontend] ←→ [Firestore] (基礎資料讀取)
      ↓  
[Frontend] ←→ [Backend Server] ←→ [Firebase Admin SDK]
      ↓              ↓                    ↓
[Stripe API]   [Nodemailer]     [Firestore/Storage]
```

### **功能分層**
### **🆓 免費功能 (直接使用 Firebase)**
- 用戶註冊/登入 (Firebase Auth)
- 基礎專案管理 (最多 5 個) - 直接操作 Firestore
- 簡單客戶資料管理 (最多 20 個) - 直接操作 Firestore  
- 基礎儀表板 - 直接讀取 Firestore
- 個人資料編輯 - 直接操作 Firestore

### **💰 付費功能 (通過後端 API)**
- 無限專案管理 - 後端 API 驗證權限
- 合約生成與管理 - 後端 API + PDF 生成
- 發票生成與寄送 - 後端 API + Email 發送
- PDF 生成與下載 - 後端 Puppeteer 
- 高級報表與分析 - 後端資料分析
- 批量操作功能 - 後端 API
- 資料備份與匯出 - 後端 API

### **付費功能保護策略**
1. **前端檢查**: 訂閱狀態控制 UI 顯示
2. **後端 API 驗證**: Firebase Token + 訂閱狀態驗證
3. **Firestore Rules**: 基礎資料保護

## 3. 後端 Server API 設計

### **Express.js 服務器架構**
```javascript
// server.js
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const app = express();

// Firebase Admin 初始化
admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET
});

const db = admin.firestore();
const bucket = admin.storage().bucket();

// 中間件
app.use(cors());
app.use(express.json());

// Firebase Token 驗證中間件
const verifyFirebaseToken = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// 訂閱狀態驗證中間件
const verifyPremiumSubscription = async (req, res, next) => {
  try {
    const userId = req.user.uid;
    
    // 從 Firestore 獲取用戶訂閱狀態
    const userDoc = await db.collection('users').doc(userId).get();
    const userData = userDoc.data();
    
    if (!userData) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    if (userData.subscription !== 'premium' || userData.subscriptionStatus !== 'active') {
      return res.status(403).json({ 
        error: 'Premium subscription required',
        upgradeUrl: '/pricing'
      });
    }
    
    req.userSubscription = userData;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Subscription verification failed' });
  }
};

// API 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/subscription', verifyFirebaseToken, require('./routes/subscription'));
app.use('/api/contracts', verifyFirebaseToken, verifyPremiumSubscription, require('./routes/contracts'));
app.use('/api/invoices', verifyFirebaseToken, verifyPremiumSubscription, require('./routes/invoices'));
app.use('/api/reports', verifyFirebaseToken, verifyPremiumSubscription, require('./routes/reports'));

app.listen(process.env.PORT || 3001);
```

### **合約管理 API (付費功能)**
```javascript
// routes/contracts.js
const express = require('express');
const admin = require('firebase-admin');
const puppeteer = require('puppeteer');
const router = express.Router();

const db = admin.firestore();
const bucket = admin.storage().bucket();

// 創建合約
router.post('/', async (req, res) => {
  try {
    const userId = req.user.uid;
    const contractData = {
      ...req.body,
      userId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'draft'
    };
    
    const docRef = await db.collection('contracts').add(contractData);
    
    res.json({ 
      success: true, 
      contractId: docRef.id,
      message: 'Contract created successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 生成合約 PDF
router.post('/:id/generate-pdf', async (req, res) => {
  try {
    const contractId = req.params.id;
    const userId = req.user.uid;
    
    // 獲取合約資料
    const contractDoc = await db.collection('contracts').doc(contractId).get();
    const contractData = contractDoc.data();
    
    if (!contractData || contractData.userId !== userId) {
      return res.status(404).json({ error: 'Contract not found' });
    }
    
    // 使用 Puppeteer 生成 PDF
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    // 渲染合約 HTML 模板
    const html = generateContractHTML(contractData);
    await page.setContent(html);
    
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true
    });
    
    await browser.close();
    
    // 上傳到 Firebase Storage
    const fileName = `contracts/${userId}/${contractId}_${Date.now()}.pdf`;
    const file = bucket.file(fileName);
    
    await file.save(pdfBuffer, {
      metadata: { contentType: 'application/pdf' }
    });
    
    // 獲取下載 URL
    const [downloadURL] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + 24 * 60 * 60 * 1000 // 24 hours
    });
    
    // 更新合約記錄
    await db.collection('contracts').doc(contractId).update({
      pdfUrl: fileName,
      pdfGeneratedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.json({ 
      success: true, 
      downloadURL,
      fileName 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 獲取用戶所有合約
router.get('/', async (req, res) => {
  try {
    const userId = req.user.uid;
    
    const snapshot = await db.collection('contracts')
      .where('userId', '==', userId)
      .orderBy('createdAt', 'desc')
      .get();
    
    const contracts = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    res.json({ contracts });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

// HTML 模板生成函數
function generateContractHTML(contractData) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Contract - ${contractData.contractNumber}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; }
        .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 20px; }
        .parties { display: flex; justify-content: space-between; margin: 30px 0; }
        .party { flex: 1; }
        .terms { margin: 20px 0; }
        .signature-section { margin-top: 50px; display: flex; justify-content: space-between; }
        .signature-box { width: 200px; border-top: 1px solid #000; text-align: center; padding-top: 5px; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>FREELANCE SERVICE AGREEMENT</h1>
        <p>Contract Number: ${contractData.contractNumber}</p>
        <p>Date: ${new Date().toLocaleDateString('en-US')}</p>
      </div>
      
      <div class="parties">
        <div class="party">
          <h3>Service Provider</h3>
          <p><strong>${contractData.freelancer.name}</strong></p>
          <p>${contractData.freelancer.address}</p>
          <p>EIN: ${contractData.freelancer.ein}</p>
        </div>
        <div class="party">
          <h3>Client</h3>
          <p><strong>${contractData.client.companyName}</strong></p>
          <p>Contact: ${contractData.client.contactPerson}</p>
          <p>${contractData.client.address}</p>
          <p>EIN: ${contractData.client.ein}</p>
        </div>
      </div>
      
      <div class="terms">
        <h3>Project Details</h3>
        <p><strong>Amount:</strong> $${contractData.amount.toLocaleString()}</p>
        <p><strong>Start Date:</strong> ${contractData.startDate.toDate().toLocaleDateString('en-US')}</p>
        <p><strong>End Date:</strong> ${contractData.endDate.toDate().toLocaleDateString('en-US')}</p>
        
        <h3>Terms and Conditions</h3>
        <p>${contractData.terms}</p>
      </div>
      
      <div class="signature-section">
        <div>
          <div class="signature-box">Service Provider Signature</div>
          <p>Date: _____________</p>
        </div>
        <div>
          <div class="signature-box">Client Signature</div>
          <p>Date: _____________</p>
        </div>
      </div>
    </body>
    </html>
  `;
}
```

```javascript
// routes/invoices.js
const express = require('express');
const admin = require('firebase-admin');
const puppeteer = require('puppeteer');
const nodemailer = require('nodemailer');
const router = express.Router();

const db = admin.firestore();
const bucket = admin.storage().bucket();

// 創建發票
router.post('/', async (req, res) => {
  try {
    const userId = req.user.uid;
    const invoiceData = {
      ...req.body,
      userId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'draft'
    };
    
    // 自動生成發票號碼
    if (!invoiceData.invoiceNumber) {
      const count = await getInvoiceCount(userId);
      invoiceData.invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;
    }
    
    const docRef = await db.collection('invoices').add(invoiceData);
    
    res.json({ 
      success: true, 
      invoiceId: docRef.id,
      invoiceNumber: invoiceData.invoiceNumber,
      message: 'Invoice created successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 生成發票 PDF
router.post('/:id/generate-pdf', async (req, res) => {
  try {
    const invoiceId = req.params.id;
    const userId = req.user.uid;
    
    const invoiceDoc = await db.collection('invoices').doc(invoiceId).get();
    const invoiceData = invoiceDoc.data();
    
    if (!invoiceData || invoiceData.userId !== userId) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    const html = generateInvoiceHTML(invoiceData);
    await page.setContent(html);
    
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true
    });
    
    await browser.close();
    
    // 上傳到 Firebase Storage
    const fileName = `invoices/${userId}/${invoiceId}_${Date.now()}.pdf`;
    const file = bucket.file(fileName);
    
    await file.save(pdfBuffer, {
      metadata: { contentType: 'application/pdf' }
    });
    
    const [downloadURL] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + 24 * 60 * 60 * 1000
    });
    
    await db.collection('invoices').doc(invoiceId).update({
      pdfUrl: fileName,
      pdfGeneratedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.json({ 
      success: true, 
      downloadURL,
      fileName 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 發送發票 Email
router.post('/:id/send-email', async (req, res) => {
  try {
    const invoiceId = req.params.id;
    const userId = req.user.uid;
    const { to, subject, message } = req.body;
    
    const invoiceDoc = await db.collection('invoices').doc(invoiceId).get();
    const invoiceData = invoiceDoc.data();
    
    if (!invoiceData || invoiceData.userId !== userId) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    
    // 如果沒有 PDF，先生成
    let pdfBuffer;
    if (!invoiceData.pdfUrl) {
      const browser = await puppeteer.launch();
      const page = await browser.newPage();
      const html = generateInvoiceHTML(invoiceData);
      await page.setContent(html);
      pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
      await browser.close();
    } else {
      // 從 Storage 下載現有 PDF
      const file = bucket.file(invoiceData.pdfUrl);
      const [buffer] = await file.download();
      pdfBuffer = buffer;
    }
    
    // 發送 Email
    const transporter = nodemailer.createTransporter({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });
    
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: to,
      subject: subject || `Invoice ${invoiceData.invoiceNumber}`,
      text: message || `Please find attached invoice ${invoiceData.invoiceNumber}.`,
      attachments: [
        {
          filename: `${invoiceData.invoiceNumber}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf'
        }
      ]
    });
    
    // 更新發票狀態
    await db.collection('invoices').doc(invoiceId).update({
      status: 'sent',
      emailSentDate: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.json({ success: true, message: 'Invoice sent successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 獲取用戶所有發票
router.get('/', async (req, res) => {
  try {
    const userId = req.user.uid;
    const { status, limit = 50 } = req.query;
    
    let query = db.collection('invoices')
      .where('userId', '==', userId)
      .orderBy('createdAt', 'desc');
    
    if (status) {
      query = query.where('status', '==', status);
    }
    
    const snapshot = await query.limit(parseInt(limit)).get();
    
    const invoices = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    res.json({ invoices });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 標記發票為已付款
router.patch('/:id/mark-paid', async (req, res) => {
  try {
    const invoiceId = req.params.id;
    const userId = req.user.uid;
    
    const invoiceDoc = await db.collection('invoices').doc(invoiceId).get();
    if (!invoiceDoc.exists || invoiceDoc.data().userId !== userId) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    
    await db.collection('invoices').doc(invoiceId).update({
      status: 'paid',
      paidDate: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.json({ success: true, message: 'Invoice marked as paid' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 輔助函數
async function getInvoiceCount(userId) {
  const snapshot = await db.collection('invoices').where('userId', '==', userId).get();
  return snapshot.size;
}

function generateInvoiceHTML(invoiceData) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Invoice - ${invoiceData.invoiceNumber}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        .header { text-align: center; color: #333; border-bottom: 2px solid #0066cc; padding-bottom: 20px; }
        .invoice-details { display: flex; justify-content: space-between; margin: 30px 0; }
        .bill-to { flex: 1; margin-right: 20px; }
        .invoice-info { flex: 1; text-align: right; }
        .items-table { width: 100%; border-collapse: collapse; margin: 30px 0; }
        .items-table th, .items-table td { border: 1px solid #ddd; padding: 12px; text-align: left; }
        .items-table th { background-color: #f2f2f2; font-weight: bold; }
        .total-section { text-align: right; margin-top: 20px; }
        .total-row { display: flex; justify-content: flex-end; margin: 5px 0; }
        .total-label { margin-right: 20px; font-weight: bold; }
        .grand-total { font-size: 1.2em; color: #0066cc; font-weight: bold; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>INVOICE</h1>
        <p>Invoice #: ${invoiceData.invoiceNumber}</p>
      </div>
      
      <div class="invoice-details">
        <div class="bill-to">
          <h3>Bill To:</h3>
          <p><strong>${invoiceData.client.companyName || invoiceData.client.name}</strong></p>
          <p>${invoiceData.client.contactPerson || ''}</p>
          <p>${invoiceData.client.address}</p>
          <p>${invoiceData.client.email}</p>
          ${invoiceData.client.ein ? `<p>EIN: ${invoiceData.client.ein}</p>` : ''}
        </div>
        
        <div class="invoice-info">
          <p><strong>Issue Date:</strong> ${invoiceData.issueDate.toDate().toLocaleDateString('en-US')}</p>
          <p><strong>Due Date:</strong> ${invoiceData.dueDate.toDate().toLocaleDateString('en-US')}</p>
          <p><strong>Status:</strong> ${invoiceData.status.toUpperCase()}</p>
        </div>
      </div>
      
      <table class="items-table">
        <thead>
          <tr>
            <th>Description</th>
            <th>Quantity</th>
            <th>Unit Price</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${invoiceData.items.map(item => `
            <tr>
              <td>${item.description}</td>
              <td>${item.quantity}</td>
              <td>$${item.unitPrice.toFixed(2)}</td>
              <td>$${(item.quantity * item.unitPrice).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      <div class="total-section">
        <div class="total-row">
          <span class="total-label">Subtotal:</span>
          <span>$${invoiceData.subtotal.toFixed(2)}</span>
        </div>
        ${invoiceData.taxRate > 0 ? `
          <div class="total-row">
            <span class="total-label">Tax (${invoiceData.taxRate}%):</span>
            <span>$${invoiceData.taxAmount.toFixed(2)}</span>
          </div>
        ` : ''}
        <div class="total-row grand-total">
          <span class="total-label">Total:</span>
          <span>$${invoiceData.total.toFixed(2)}</span>
        </div>
      </div>
      
      ${invoiceData.notes ? `
        <div style="margin-top: 40px;">
          <h4>Notes:</h4>
          <p>${invoiceData.notes}</p>
        </div>
      ` : ''}
    </body>
    </html>
  `;
}

module.exports = router;
```

```javascript
// routes/reports.js
const express = require('express');
const admin = require('firebase-admin');
const puppeteer = require('puppeteer');
const router = express.Router();

const db = admin.firestore();

// 生成收益報表
router.get('/revenue', async (req, res) => {
  try {
    const userId = req.user.uid;
    const { startDate, endDate, period = 'monthly' } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(endDate) : new Date();
    
    // 獲取期間內的發票數據
    const invoicesSnapshot = await db.collection('invoices')
      .where('userId', '==', userId)
      .where('status', '==', 'paid')
      .where('paidDate', '>=', admin.firestore.Timestamp.fromDate(start))
      .where('paidDate', '<=', admin.firestore.Timestamp.fromDate(end))
      .get();
    
    const invoices = invoicesSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // 計算總收益
    const totalRevenue = invoices.reduce((sum, invoice) => sum + invoice.total, 0);
    const averageInvoiceValue = invoices.length > 0 ? totalRevenue / invoices.length : 0;
    
    // 按月份分組 (如果是年度報表)
    const monthlyBreakdown = {};
    invoices.forEach(invoice => {
      const month = invoice.paidDate.toDate().toISOString().slice(0, 7); // YYYY-MM
      if (!monthlyBreakdown[month]) {
        monthlyBreakdown[month] = { revenue: 0, count: 0 };
      }
      monthlyBreakdown[month].revenue += invoice.total;
      monthlyBreakdown[month].count += 1;
    });
    
    // 客戶收益分析
    const clientRevenue = {};
    invoices.forEach(invoice => {
      const clientName = invoice.client.companyName || invoice.client.name;
      if (!clientRevenue[clientName]) {
        clientRevenue[clientName] = 0;
      }
      clientRevenue[clientName] += invoice.total;
    });
    
    const topClients = Object.entries(clientRevenue)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([name, revenue]) => ({ name, revenue }));
    
    const reportData = {
      period: { start, end },
      totalRevenue,
      invoicesCount: invoices.length,
      averageInvoiceValue,
      monthlyBreakdown,
      topClients,
      generatedAt: new Date()
    };
    
    res.json({ success: true, data: reportData });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 生成專案摘要報表
router.get('/projects', async (req, res) => {
  try {
    const userId = req.user.uid;
    const { startDate, endDate } = req.query;
    
    let query = db.collection('projects').where('userId', '==', userId);
    
    if (startDate && endDate) {
      const start = admin.firestore.Timestamp.fromDate(new Date(startDate));
      const end = admin.firestore.Timestamp.fromDate(new Date(endDate));
      query = query.where('createdAt', '>=', start).where('createdAt', '<=', end);
    }
    
    const projectsSnapshot = await query.get();
    const projects = projectsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // 專案狀態統計
    const statusCounts = projects.reduce((counts, project) => {
      counts[project.status] = (counts[project.status] || 0) + 1;
      return counts;
    }, {});
    
    // 平均專案預算
    const totalBudget = projects.reduce((sum, project) => sum + (project.budget || 0), 0);
    const averageBudget = projects.length > 0 ? totalBudget / projects.length : 0;
    
    // 客戶專案分佈
    const clientProjects = {};
    projects.forEach(project => {
      const clientName = project.client.name;
      if (!clientProjects[clientName]) {
        clientProjects[clientName] = { count: 0, totalBudget: 0 };
      }
      clientProjects[clientName].count += 1;
      clientProjects[clientName].totalBudget += project.budget || 0;
    });
    
    const reportData = {
      totalProjects: projects.length,
      statusBreakdown: statusCounts,
      totalBudget,
      averageBudget,
      clientDistribution: clientProjects,
      generatedAt: new Date()
    };
    
    res.json({ success: true, data: reportData });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 生成客戶分析報表
router.get('/clients', async (req, res) => {
  try {
    const userId = req.user.uid;
    
    // 獲取所有客戶
    const clientsSnapshot = await db.collection('clients')
      .where('userId', '==', userId)
      .get();
    
    const clients = clientsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // 獲取所有專案
    const projectsSnapshot = await db.collection('projects')
      .where('userId', '==', userId)
      .get();
    
    const projects = projectsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // 獲取所有已付款發票
    const invoicesSnapshot = await db.collection('invoices')
      .where('userId', '==', userId)
      .where('status', '==', 'paid')
      .get();
    
    const invoices = invoicesSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    // 分析每個客戶
    const clientAnalysis = clients.map(client => {
      const clientProjects = projects.filter(project => 
        project.client.name === client.name || project.client.id === client.id
      );
      
      const clientInvoices = invoices.filter(invoice => 
        invoice.client.name === client.name || 
        invoice.client.companyName === client.name
      );
      
      const totalRevenue = clientInvoices.reduce((sum, invoice) => sum + invoice.total, 0);
      const averageProjectValue = clientProjects.length > 0 
        ? clientProjects.reduce((sum, project) => sum + (project.budget || 0), 0) / clientProjects.length 
        : 0;
      
      return {
        id: client.id,
        name: client.name,
        projectCount: clientProjects.length,
        totalRevenue,
        averageProjectValue,
        lastProjectDate: clientProjects.length > 0 
          ? new Date(Math.max(...clientProjects.map(p => p.createdAt.toDate()))) 
          : null
      };
    });
    
    // 排序客戶 (按收益)
    clientAnalysis.sort((a, b) => b.totalRevenue - a.totalRevenue);
    
    const reportData = {
      totalClients: clients.length,
      topClients: clientAnalysis.slice(0, 10),
      totalRevenue: clientAnalysis.reduce((sum, client) => sum + client.totalRevenue, 0),
      averageRevenuePerClient: clientAnalysis.length > 0 
        ? clientAnalysis.reduce((sum, client) => sum + client.totalRevenue, 0) / clientAnalysis.length 
        : 0,
      generatedAt: new Date()
    };
    
    res.json({ success: true, data: reportData });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 生成報表 PDF
router.post('/generate-pdf', async (req, res) => {
  try {
    const userId = req.user.uid;
    const { type, data, title } = req.body;
    
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    const html = generateReportHTML(type, data, title);
    await page.setContent(html);
    
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '20px', bottom: '20px', left: '20px', right: '20px' }
    });
    
    await browser.close();
    
    // 儲存到 Storage
    const fileName = `reports/${userId}/${type}_${Date.now()}.pdf`;
    const file = admin.storage().bucket().file(fileName);
    
    await file.save(pdfBuffer, {
      metadata: { contentType: 'application/pdf' }
    });
    
    const [downloadURL] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + 24 * 60 * 60 * 1000
    });
    
    // 儲存報表記錄
    await db.collection('reports').add({
      userId,
      type,
      title,
      pdfUrl: fileName,
      generatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.json({ success: true, downloadURL, fileName });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function generateReportHTML(type, data, title) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${title}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { text-align: center; color: #333; border-bottom: 2px solid #0066cc; padding-bottom: 20px; margin-bottom: 30px; }
        .summary-card { background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0; }
        .metric { display: inline-block; margin: 10px 20px; text-align: center; }
        .metric-value { font-size: 2em; font-weight: bold; color: #0066cc; }
        .metric-label { font-size: 0.9em; color: #666; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
        th { background-color: #f2f2f2; font-weight: bold; }
        .chart-placeholder { height: 200px; background: #f8f9fa; display: flex; align-items: center; justify-content: center; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${title}</h1>
        <p>Generated on ${new Date().toLocaleDateString('en-US')}</p>
      </div>
      
      ${type === 'revenue' ? generateRevenueReportHTML(data) : ''}
      ${type === 'projects' ? generateProjectsReportHTML(data) : ''}
      ${type === 'clients' ? generateClientsReportHTML(data) : ''}
    </body>
    </html>
  `;
}

function generateRevenueReportHTML(data) {
  return `
    <div class="summary-card">
      <div class="metric">
        <div class="metric-value">$${data.totalRevenue.toLocaleString()}</div>
        <div class="metric-label">Total Revenue</div>
      </div>
      <div class="metric">
        <div class="metric-value">${data.invoicesCount}</div>
        <div class="metric-label">Paid Invoices</div>
      </div>
      <div class="metric">
        <div class="metric-value">$${data.averageInvoiceValue.toFixed(0)}</div>
        <div class="metric-label">Average Invoice</div>
      </div>
    </div>
    
    <h3>Top Clients by Revenue</h3>
    <table>
      <thead>
        <tr><th>Client</th><th>Revenue</th></tr>
      </thead>
      <tbody>
        ${data.topClients.map(client => `
          <tr>
            <td>${client.name}</td>
            <td>$${client.revenue.toLocaleString()}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    
    <h3>Monthly Breakdown</h3>
    <table>
      <thead>
        <tr><th>Month</th><th>Revenue</th><th>Invoices</th></tr>
      </thead>
      <tbody>
        ${Object.entries(data.monthlyBreakdown).map(([month, breakdown]) => `
          <tr>
            <td>${month}</td>
            <td>$${breakdown.revenue.toLocaleString()}</td>
            <td>${breakdown.count}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function generateProjectsReportHTML(data) {
  return `
    <div class="summary-card">
      <div class="metric">
        <div class="metric-value">${data.totalProjects}</div>
        <div class="metric-label">Total Projects</div>
      </div>
      <div class="metric">
        <div class="metric-value">$${data.totalBudget.toLocaleString()}</div>
        <div class="metric-label">Total Budget</div>
      </div>
      <div class="metric">
        <div class="metric-value">$${data.averageBudget.toFixed(0)}</div>
        <div class="metric-label">Average Budget</div>
      </div>
    </div>
    
    <h3>Projects by Status</h3>
    <table>
      <thead>
        <tr><th>Status</th><th>Count</th></tr>
      </thead>
      <tbody>
        ${Object.entries(data.statusBreakdown).map(([status, count]) => `
          <tr>
            <td>${status.charAt(0).toUpperCase() + status.slice(1)}</td>
            <td>${count}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function generateClientsReportHTML(data) {
  return `
    <div class="summary-card">
      <div class="metric">
        <div class="metric-value">${data.totalClients}</div>
        <div class="metric-label">Total Clients</div>
      </div>
      <div class="metric">
        <div class="metric-value">$${data.totalRevenue.toLocaleString()}</div>
        <div class="metric-label">Total Revenue</div>
      </div>
      <div class="metric">
        <div class="metric-value">$${data.averageRevenuePerClient.toFixed(0)}</div>
        <div class="metric-label">Avg Revenue/Client</div>
      </div>
    </div>
    
    <h3>Top Clients</h3>
    <table>
      <thead>
        <tr><th>Client</th><th>Projects</th><th>Revenue</th><th>Avg Project Value</th></tr>
      </thead>
      <tbody>
        ${data.topClients.map(client => `
          <tr>
            <td>${client.name}</td>
            <td>${client.projectCount}</td>
            <td>$${client.totalRevenue.toLocaleString()}</td>
            <td>$${client.averageProjectValue.toFixed(0)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

module.exports = router;
```

## 4. 頁面路由結構 & 權限控制

### **路由結構**
```
/login (public)
/register (public)
/pricing (public) - 付費方案頁面

// 免費用戶可訪問
/dashboard (protected)
/projects (protected) - 限制最多 5 個
/clients (protected) - 基礎客戶管理
/profile (protected)

// 付費用戶專屬 (Premium Routes)
/contracts (premium) - 合約管理
  /contracts/:id (premium)
  /contracts/new (premium)
/invoices (premium) - 發票管理
  /invoices/:id (premium) 
  /invoices/new (premium)
/reports (premium) - 進階報表
/integrations (premium) - 第三方整合
/settings/billing (premium) - 帳單設定
```

### **Custom Claims 路由保護機制**
```javascript
// guards/RouteGuards.js
import { useAuth } from '../context/AuthContext';
import { useAuthIdToken } from 'react-firebase-hooks/auth';

// 基礎認證保護
export const PrivateRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  
  if (loading) return <LoadingSpinner />;
  if (!currentUser) return <Navigate to="/login" />;
  
  return children;
};

// 付費功能保護 (基於 Custom Claims)
export const PremiumRoute = ({ children, feature }) => {
  const { currentUser } = useAuth();
  const [token, loading] = useAuthIdToken(currentUser);
  
  if (loading) return <LoadingSpinner />;
  
  if (!token) {
    return <Navigate to="/login" />;
  }
  
  // 解析 Custom Claims
  const claims = token.claims;
  const subscription = claims.subscription || 'free';
  const subscriptionStatus = claims.subscriptionStatus || 'inactive';
  const features = claims.features || [];
  
  // 檢查付費狀態
  if (subscription === 'free' || subscriptionStatus !== 'active') {
    return <UpgradePrompt feature={feature} />;
  }
  
  // 檢查功能權限
  if (!features.includes(feature)) {
    return <UpgradePrompt feature={feature} />;
  }
  
  return children;
};

// 數量限制保護
export const LimitProtectedRoute = ({ children, limit, current, feature }) => {
  const { currentUser } = useAuth();
  const [token] = useAuthIdToken(currentUser);
  
  const claims = token?.claims || {};
  const subscription = claims.subscription || 'free';
  
  // Premium 用戶無限制
  if (subscription === 'premium' && claims.subscriptionStatus === 'active') {
    return children;
  }
  
  // 免費用戶檢查限制
  if (current >= limit) {
    return <UpgradePrompt reason="limit_reached" feature={feature} />;
  }
  
  return children;
};
```

## 5. 響應式設計策略

### 5.1 Bootstrap 5 Breakpoints
```scss
// Extra small devices (portrait phones, less than 576px)
// Small devices (landscape phones, 576px and up)
// Medium devices (tablets, 768px and up) 
// Large devices (desktops, 992px and up)
// Extra large devices (large desktops, 1200px and up)
```

### 5.2 響應式佈局規劃
**Desktop (≥992px)**
- Sidebar 固定 250px 寬度
- Main content 佔據剩餘空間
- Dashboard 卡片 4 欄排列 (col-lg-3)
- 表格顯示所有欄位

**Tablet (768px-991px)**
- Sidebar 收合為可展開的 Offcanvas
- Dashboard 卡片 2 欄排列 (col-md-6)
- 表格隱藏次要欄位

**Mobile (≤767px)**
- Sidebar 完全隱藏，使用 top navbar + hamburger menu
- Dashboard 卡片單欄排列 (col-12)
- 表格轉換為 Card 列表模式
- 使用 horizontal scrolling tables

### 5.3 Mobile-First CSS Classes
```jsx
<div className="row g-3">
  <div className="col-12 col-md-6 col-lg-3">
    <div className="card">...</div>
  </div>
</div>

<div className="d-none d-md-table-cell">Desktop Only Column</div>
<div className="d-md-none">Mobile Only Content</div>
```

3. Dashboard 設計
3.1 Layout (Bootstrap 5 + 響應式)
+-----------------------------------------------------+
| Header: Freelancer Portal | 用戶名稱 | 登出按鈕     |
+---------------------+-------------------------------+
| Sidebar             | Main Content                 |
| - Dashboard         | - KPI 卡片區                  |
| - Projects          | - 專案列表 (Table)           |
| - Contracts         | - 最近合約列表 (Table)       |
| - Invoices          | - 最近發票列表 (Table)       |
+---------------------+-------------------------------+

3.2 KPI 卡片區 (響應式 Bootstrap Cards + Loading States)
```jsx
<div className="row g-3">
  <div className="col-12 col-md-6 col-lg-3">
    <div className="card text-white bg-primary mb-3">
      <div className="card-body">
        {loading ? (
          <div className="placeholder-glow">
            <span className="placeholder col-6"></span>
            <span className="placeholder col-4"></span>
          </div>
        ) : (
          <>
            <h5 className="card-title">
              <i className="bi bi-briefcase me-2"></i>
              進行中專案
            </h5>
            <p className="card-text display-4">5</p>
            <small className="opacity-75">+2 本月</small>
          </>
        )}
      </div>
    </div>
  </div>
  
  <div className="col-12 col-md-6 col-lg-3">
    <div className="card text-white bg-success mb-3">
      <div className="card-body">
        <h5 className="card-title">
          <i className="bi bi-file-earmark-text me-2"></i>
          待簽合約
        </h5>
        <p className="card-text display-4">3</p>
        <small className="opacity-75">價值 $8,500</small>
      </div>
    </div>
  </div>
  
  <div className="col-12 col-md-6 col-lg-3">
    <div className="card text-white bg-warning mb-3">
      <div className="card-body">
        <h5 className="card-title">
          <i className="bi bi-currency-dollar me-2"></i>
          Pending Invoices
        </h5>
        <p className="card-text display-4">$2,500</p>
        <small className="opacity-75">1 Overdue</small>
      </div>
    </div>
  </div>
  
  <div className="col-12 col-md-6 col-lg-3">
    <div className="card text-white bg-info mb-3">
      <div className="card-body">
        <h5 className="card-title">
          <i className="bi bi-graph-up me-2"></i>
          Total Revenue
        </h5>
        <p className="card-text display-4">$12,300</p>
        <small className="opacity-75">+15% this month</small>
      </div>
    </div>
  </div>
</div>
```

3.3 專案列表 (Bootstrap Table)
<table className="table table-striped">
  <thead>
    <tr>
      <th>專案名稱</th>
      <th>客戶</th>
      <th>狀態</th>
      <th>截止日期</th>
      <th>操作</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>網站設計</td>
      <td>Acme Corp</td>
      <td><span className="badge bg-primary">進行中</span></td>
      <td>2025-09-30</td>
      <td>
        <button className="btn btn-sm btn-outline-primary">查看</button>
        <button className="btn btn-sm btn-outline-secondary">編輯</button>
      </td>
    </tr>
  </tbody>
</table>

3.4 最近合約 & 發票列表

使用相同 <table className="table table-hover"> 排版

狀態用 <span className="badge bg-success/danger"> 標示

按鈕：查看 PDF / 下載 / 發送

3.5 Sidebar (Bootstrap 5 Offcanvas / 固定)
<nav className="d-flex flex-column flex-shrink-0 p-3 bg-light" style={{width: '250px'}}>
  <a href="/dashboard" className="d-flex align-items-center mb-3 mb-md-0 me-md-auto link-dark text-decoration-none">
    <span className="fs-4">Dashboard</span>
  </a>
  <hr />
  <ul className="nav nav-pills flex-column mb-auto">
    <li className="nav-item"><a href="/dashboard" className="nav-link active">首頁</a></li>
    <li><a href="/projects" className="nav-link link-dark">專案管理</a></li>
    <li><a href="/contracts" className="nav-link link-dark">合約管理</a></li>
    <li><a href="/invoices" className="nav-link link-dark">發票管理</a></li>
  </ul>
</nav>

3.6 功能按鈕

新增專案/合約/發票 → 使用 Bootstrap Modal (<Modal>) 表單

PDF 預覽 / 下載 → 按鈕觸發 jsPDF

4. Component 分解
/src
  /components
    Header.js
    Sidebar.js
    DashboardCards.js
    ProjectTable.js
    ContractTable.js
    InvoiceTable.js
    ProjectFormModal.js
    ContractFormModal.js
    InvoiceFormModal.js
  /pages
    Login.js
    Register.js
    Dashboard.js
    Projects.js
    Contracts.js
    Invoices.js
  /context
    AuthContext.js (Firebase 認證)
    ProjectContext.js (Firestore 免費功能)
    SubscriptionContext.js (訂閱狀態管理)
    NotificationContext.js
  /services
    firebase/
      auth.js (Firebase Auth 服務)
      firestore.js (免費功能資料操作)
      storage.js (基礎檔案儲存)
      config.js (Firebase 配置)
    api/
      apiClient.js (後端 API 客戶端)
      contractsApi.js (合約 API)
      invoicesApi.js (發票 API)
      subscriptionApi.js (訂閱 API)
      paymentsApi.js (付款 API)
  /hooks
    useAuth.js
    useProjects.js
    useContracts.js
    useInvoices.js
    useLocalStorage.js
  /utils
    validation.js
    dateHelper.js
    pdfGenerator.js
    constants.js
  /guards
    PrivateRoute.js
    PublicRoute.js
  App.js
  index.js

## 3.5 狀態管理架構

### AuthContext 設計 (Firebase Auth)
```javascript
// context/AuthContext.js
import { createContext, useContext, useState, useEffect } from 'react';
import { auth } from '../firebase/config';
import { 
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';

const AuthContext = createContext({
  currentUser: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  login: () => {},
  register: () => {},
  logout: () => {},
  updateUserProfile: () => {}
});

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 監聽認證狀態變化
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const login = async (email, password) => {
    try {
      setError(null);
      setLoading(true);
      const result = await signInWithEmailAndPassword(auth, email, password);
      return result.user;
    } catch (error) {
      setError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const register = async (email, password, displayName) => {
    try {
      setError(null);
      setLoading(true);
      const result = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(result.user, { displayName });
      return result.user;
    } catch (error) {
      setError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      setError(error.message);
      throw error;
    }
  };

  const value = {
    currentUser,
    isAuthenticated: !!currentUser,
    loading,
    error,
    login,
    register,
    logout,
    updateUserProfile: (data) => updateProfile(currentUser, data)
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
```

### ProjectContext 設計 (Firestore)
```javascript
// context/ProjectContext.js
import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { 
  collection, 
  doc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot,
  query,
  where,
  orderBy
} from 'firebase/firestore';
import { db } from '../firebase/config';

const ProjectContext = createContext({
  projects: [],
  currentProject: null,
  loading: false,
  error: null,
  createProject: () => {},
  updateProject: () => {},
  deleteProject: () => {},
  getProject: () => {},
  setCurrentProject: () => {}
});

export const ProjectProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [projects, setProjects] = useState([]);
  const [currentProject, setCurrentProject] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 即時監聽用戶的專案
  useEffect(() => {
    if (!currentUser) {
      setProjects([]);
      return;
    }

    const q = query(
      collection(db, 'projects'),
      where('userId', '==', currentUser.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const projectList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setProjects(projectList);
    });

    return unsubscribe;
  }, [currentUser]);

  const createProject = async (projectData) => {
    try {
      setLoading(true);
      setError(null);
      
      const docRef = await addDoc(collection(db, 'projects'), {
        ...projectData,
        userId: currentUser.uid,
        createdAt: new Date(),
        updatedAt: new Date(),
        status: 'draft'
      });

      return docRef.id;
    } catch (error) {
      setError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const updateProject = async (projectId, updates) => {
    try {
      setLoading(true);
      setError(null);
      
      const projectRef = doc(db, 'projects', projectId);
      await updateDoc(projectRef, {
        ...updates,
        updatedAt: new Date()
      });
    } catch (error) {
      setError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const deleteProject = async (projectId) => {
    try {
      setLoading(true);
      setError(null);
      
      await deleteDoc(doc(db, 'projects', projectId));
    } catch (error) {
      setError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const getProject = (projectId) => {
    return projects.find(p => p.id === projectId);
  };

  const value = {
    projects,
    currentProject,
    loading,
    error,
    createProject,
    updateProject,
    deleteProject,
    getProject,
    setCurrentProject
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
};

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProjects must be used within ProjectProvider');
  }
  return context;
};
```

### SubscriptionContext 設計 (付費狀態管理)
```javascript
// context/SubscriptionContext.js
import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { subscriptionApi } from '../services/api/subscriptionApi';

const SubscriptionContext = createContext({
  subscription: null,
  loading: false,
  error: null,
  isPremium: false,
  hasAccess: () => false,
  upgradeToPremuim: () => {},
  cancelSubscription: () => {}
});

export const SubscriptionProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 載入訂閱狀態
  useEffect(() => {
    if (!currentUser) {
      setSubscription(null);
      return;
    }

    loadSubscription();
  }, [currentUser]);

  const loadSubscription = async () => {
    try {
      setLoading(true);
      setError(null);
      const subData = await subscriptionApi.getCurrentSubscription();
      setSubscription(subData);
    } catch (error) {
      setError(error.message);
      // 如果沒有訂閱，設置為免費方案
      setSubscription({ 
        plan: 'free', 
        status: 'active',
        features: ['basic_projects', 'basic_clients'] 
      });
    } finally {
      setLoading(false);
    }
  };

  const hasAccess = (feature) => {
    if (!subscription) return false;
    
    // 免費方案功能
    const freeFeatures = [
      'basic_projects', 'basic_clients', 'basic_dashboard'
    ];
    
    // 付費方案功能
    const premiumFeatures = [
      'unlimited_projects', 'contracts', 'invoices', 
      'advanced_reports', 'integrations', 'bulk_operations'
    ];

    if (subscription.plan === 'free') {
      return freeFeatures.includes(feature);
    }
    
    if (subscription.plan === 'premium' && subscription.status === 'active') {
      return [...freeFeatures, ...premiumFeatures].includes(feature);
    }
    
    return false;
  };

  const checkLimit = (feature, current) => {
    const limits = {
      free: { projects: 5, clients: 20 },
      premium: { projects: -1, clients: -1 } // -1 = unlimited
    };
    
    const plan = subscription?.plan || 'free';
    const limit = limits[plan][feature];
    
    return limit === -1 ? true : current < limit;
  };

  const upgradeToPremuim = async (priceId) => {
    try {
      setLoading(true);
      const { sessionUrl } = await subscriptionApi.createCheckoutSession(priceId);
      window.location.href = sessionUrl;
    } catch (error) {
      setError(error.message);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const value = {
    subscription,
    loading,
    error,
    isPremium: subscription?.plan === 'premium' && subscription?.status === 'active',
    hasAccess,
    checkLimit,
    upgradeToPremuim,
    reloadSubscription: loadSubscription
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscription = () => {
  const context = useContext(SubscriptionContext);
  if (!context) {
    throw new Error('useSubscription must be used within SubscriptionProvider');
  }
  return context;
};
```

### NotificationContext 設計
```javascript
const NotificationContext = createContext({
  notifications: [],
  addNotification: () => {},
  removeNotification: () => {},
  clearNotifications: () => {}
});
```

## 5. Firebase Extensions Stripe 整合

### 5.1 安裝 Firebase Stripe Extension
```bash
# 在 Firebase 控制台安裝 Stripe Extension
# 或使用 Firebase CLI
firebase ext:install firestore-stripe-payments
```

### 5.2 Stripe 付費處理 Firebase Functions
```javascript
// functions/index.js - Stripe 整合
const functions = require('firebase-functions');
const admin = require('firebase-admin');
const stripe = require('stripe')(functions.config().stripe.secret_key);

admin.initializeApp();

// 設置用戶 Custom Claims (當訂閱狀態改變時)
const setUserClaims = async (uid, subscription, subscriptionStatus, features = []) => {
  const customClaims = {
    subscription,
    subscriptionStatus,
    features,
    stripeCustomerId: null // 可選
  };
  
  await admin.auth().setCustomUserClaims(uid, customClaims);
  
  // 更新 Firestore 中的用戶資料
  await admin.firestore().collection('users').doc(uid).update({
    subscription,
    subscriptionStatus,
    features,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
};

// 創建 Stripe Checkout Session
exports.createCheckoutSession = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const { priceId } = data;
  const uid = context.auth.uid;
  const email = context.auth.token.email;

  try {
    // 查找或創建 Stripe 客戶
    let customer;
    const existingCustomers = await stripe.customers.list({
      email: email,
      limit: 1
    });

    if (existingCustomers.data.length > 0) {
      customer = existingCustomers.data[0];
    } else {
      customer = await stripe.customers.create({
        email: email,
        metadata: { firebaseUID: uid }
      });
    }

    // 創建 Checkout Session
    const session = await stripe.checkout.sessions.create({
      customer: customer.id,
      payment_method_types: ['card'],
      mode: 'subscription',
      line_items: [
        {
          price: priceId,
          quantity: 1
        }
      ],
      success_url: `${functions.config().app.url}/dashboard?success=true`,
      cancel_url: `${functions.config().app.url}/pricing?canceled=true`,
      metadata: {
        firebaseUID: uid
      }
    });

    return { sessionUrl: session.url };
  } catch (error) {
    throw new functions.https.HttpsError('internal', error.message);
  }
});

// Stripe Webhook 處理
exports.handleStripeWebhook = functions.https.onRequest(async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = functions.config().stripe.webhook_secret;

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody, sig, endpointSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // 處理不同的 Stripe 事件
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(event.data.object);
      break;
    
    case 'invoice.payment_succeeded':
      await handlePaymentSucceeded(event.data.object);
      break;
    
    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(event.data.object);
      break;
    
    case 'customer.subscription.deleted':
      await handleSubscriptionCanceled(event.data.object);
      break;
    
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  res.json({ received: true });
});

// 處理訂閱成功
const handleCheckoutCompleted = async (session) => {
  const firebaseUID = session.metadata.firebaseUID;
  
  if (firebaseUID) {
    // 獲取訂閱詳情
    const subscription = await stripe.subscriptions.retrieve(session.subscription);
    
    // 設定 Premium 權限
    await setUserClaims(firebaseUID, 'premium', 'active', [
      'unlimited_projects',
      'contracts',
      'invoices', 
      'advanced_reports',
      'integrations'
    ]);

    console.log(`User ${firebaseUID} upgraded to premium`);
  }
};

// 處理付款成功
const handlePaymentSucceeded = async (invoice) => {
  const customer = await stripe.customers.retrieve(invoice.customer);
  const firebaseUID = customer.metadata.firebaseUID;
  
  if (firebaseUID) {
    // 確保用戶保持 Premium 狀態
    await setUserClaims(firebaseUID, 'premium', 'active', [
      'unlimited_projects',
      'contracts', 
      'invoices',
      'advanced_reports',
      'integrations'
    ]);
  }
};

// 處理訂閱取消
const handleSubscriptionCanceled = async (subscription) => {
  const customer = await stripe.customers.retrieve(subscription.customer);
  const firebaseUID = customer.metadata.firebaseUID;
  
  if (firebaseUID) {
    // 降級到免費方案
    await setUserClaims(firebaseUID, 'free', 'canceled', []);
    console.log(`User ${firebaseUID} downgraded to free`);
  }
};

// 客戶門戶 (管理訂閱)
exports.createPortalSession = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  const email = context.auth.token.email;
  
  // 查找 Stripe 客戶
  const customers = await stripe.customers.list({
    email: email,
    limit: 1
  });

  if (customers.data.length === 0) {
    throw new functions.https.HttpsError('not-found', 'No customer found');
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: customers.data[0].id,
    return_url: `${functions.config().app.url}/dashboard`
  });

  return { url: session.url };
});
```
```javascript
// backend/server.js
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const app = express();

// Firebase Admin 初始化 (驗證前端 Firebase Token)
admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: 'freelancer-crm-796e7'
});

// 中間件
app.use(cors());
app.use(express.json());

// Firebase Token 驗證中間件
const verifyFirebaseToken = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// 訂閱驗證中間件
const verifySubscription = async (req, res, next) => {
  try {
    const subscription = await getSubscription(req.user.uid);
    
    if (!subscription || subscription.status !== 'active') {
      return res.status(403).json({ 
        error: 'Premium subscription required',
        upgradeUrl: '/pricing'
      });
    }
    
    req.subscription = subscription;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Subscription verification failed' });
  }
};

// API 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/subscription', verifyFirebaseToken, require('./routes/subscription'));
app.use('/api/contracts', verifyFirebaseToken, verifySubscription, require('./routes/contracts'));
app.use('/api/invoices', verifyFirebaseToken, verifySubscription, require('./routes/invoices'));
app.use('/api/reports', verifyFirebaseToken, verifySubscription, require('./routes/reports'));

app.listen(process.env.PORT || 3001);
```

### 5.2 資料庫架構 (PostgreSQL)
```sql
-- 用戶訂閱表
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid VARCHAR(128) NOT NULL UNIQUE,
  stripe_customer_id VARCHAR(255),
  stripe_subscription_id VARCHAR(255),
  plan_type VARCHAR(20) NOT NULL DEFAULT 'free',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMP,
  current_period_end TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 合約表 (付費功能)
CREATE TABLE contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid VARCHAR(128) NOT NULL,
  contract_number VARCHAR(50) NOT NULL,
  project_name VARCHAR(200) NOT NULL,
  client_data JSONB NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  terms TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'draft',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 發票表 (付費功能)  
CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid VARCHAR(128) NOT NULL,
  contract_id UUID REFERENCES contracts(id),
  invoice_number VARCHAR(50) NOT NULL,
  items JSONB NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  tax_rate DECIMAL(5,2) DEFAULT 0,
  tax_amount DECIMAL(10,2) DEFAULT 0,
  total DECIMAL(10,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'draft',
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  paid_date DATE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 付款記錄表
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES invoices(id),
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(50),
  transaction_id VARCHAR(255),
  status VARCHAR(20) DEFAULT 'pending',
  processed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### 5.3 Stripe 付費整合
```javascript
// routes/subscription.js
const express = require('express');
const admin = require('firebase-admin');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const router = express.Router();

const db = admin.firestore();

// 創建 Checkout Session
router.post('/create-checkout-session', async (req, res) => {
  try {
    const { priceId } = req.body;
    const userId = req.user.uid;
    const userEmail = req.user.email;
    
    // 查詢或創建 Stripe 客戶
    let customer = await getOrCreateStripeCustomer(userId, userEmail);
    
    const session = await stripe.checkout.sessions.create({
      customer: customer.id,
      payment_method_types: ['card'],
      mode: 'subscription',
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${process.env.FRONTEND_URL}/dashboard?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/pricing?canceled=true`,
      metadata: {
        firebase_uid: userId,
      },
      allow_promotion_codes: true,
      billing_address_collection: 'required',
    });

    res.json({ sessionUrl: session.url, sessionId: session.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 創建 Portal Session (管理訂閱)
router.post('/create-portal-session', async (req, res) => {
  try {
    const userId = req.user.uid;
    
    // 獲取用戶的 Stripe 客戶 ID
    const userDoc = await db.collection('users').doc(userId).get();
    const userData = userDoc.data();
    
    if (!userData?.stripeCustomerId) {
      return res.status(400).json({ error: 'No subscription found' });
    }
    
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: userData.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/dashboard`,
    });
    
    res.json({ url: portalSession.url });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 獲取訂閱狀態
router.get('/status', async (req, res) => {
  try {
    const userId = req.user.uid;
    
    const userDoc = await db.collection('users').doc(userId).get();
    const userData = userDoc.data();
    
    if (!userData?.stripeCustomerId) {
      return res.json({
        subscription: 'free',
        status: 'active',
        features: ['projects_limit_5', 'clients_limit_20', 'basic_dashboard']
      });
    }
    
    // 從 Stripe 獲取最新訂閱狀態
    const subscriptions = await stripe.subscriptions.list({
      customer: userData.stripeCustomerId,
      status: 'active',
      limit: 1
    });
    
    if (subscriptions.data.length === 0) {
      return res.json({
        subscription: 'free',
        status: 'active',
        features: ['projects_limit_5', 'clients_limit_20', 'basic_dashboard']
      });
    }
    
    const subscription = subscriptions.data[0];
    const features = ['unlimited_projects', 'unlimited_clients', 'contracts', 'invoices', 'reports', 'integrations'];
    
    res.json({
      subscription: 'premium',
      status: subscription.status,
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      features
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 取消訂閱
router.post('/cancel', async (req, res) => {
  try {
    const userId = req.user.uid;
    
    const userDoc = await db.collection('users').doc(userId).get();
    const userData = userDoc.data();
    
    if (!userData?.stripeCustomerId) {
      return res.status(400).json({ error: 'No subscription found' });
    }
    
    const subscriptions = await stripe.subscriptions.list({
      customer: userData.stripeCustomerId,
      status: 'active',
      limit: 1
    });
    
    if (subscriptions.data.length === 0) {
      return res.status(400).json({ error: 'No active subscription found' });
    }
    
    const subscription = subscriptions.data[0];
    await stripe.subscriptions.update(subscription.id, {
      cancel_at_period_end: true
    });
    
    res.json({ success: true, message: 'Subscription will cancel at period end' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Stripe Webhook 處理
router.post('/stripe-webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook signature verification failed.`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object);
        break;
      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object);
        break;
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await handleSubscriptionCanceled(event.data.object);
        break;
      case 'invoice.payment_succeeded':
        await handlePaymentSucceeded(event.data.object);
        break;
      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object);
        break;
      default:
        console.log(`Unhandled event type: ${event.type}`);
    }
  } catch (error) {
    console.error('Webhook handler error:', error);
    return res.status(400).json({ error: 'Webhook handler failed' });
  }

  res.json({ received: true });
});

// Webhook 處理函數
async function handleCheckoutCompleted(session) {
  const firebaseUid = session.metadata.firebase_uid;
  if (!firebaseUid) return;
  
  await db.collection('users').doc(firebaseUid).update({
    stripeCustomerId: session.customer,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
}

async function handleSubscriptionCreated(subscription) {
  const customer = await stripe.customers.retrieve(subscription.customer);
  const firebaseUid = customer.metadata.firebase_uid;
  
  if (!firebaseUid) return;
  
  // 更新 Firebase Custom Claims
  await admin.auth().setCustomUserClaims(firebaseUid, {
    subscription: 'premium',
    subscriptionStatus: subscription.status,
    stripeCustomerId: subscription.customer,
    features: [
      'unlimited_projects', 
      'unlimited_clients', 
      'contracts', 
      'invoices', 
      'reports', 
      'integrations'
    ]
  });
  
  // 更新 Firestore 用戶記錄
  await db.collection('users').doc(firebaseUid).update({
    subscription: 'premium',
    subscriptionStatus: subscription.status,
    stripeCustomerId: subscription.customer,
    currentPeriodStart: new Date(subscription.current_period_start * 1000),
    currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
}

async function handleSubscriptionUpdated(subscription) {
  const customer = await stripe.customers.retrieve(subscription.customer);
  const firebaseUid = customer.metadata.firebase_uid;
  
  if (!firebaseUid) return;
  
  const isActive = subscription.status === 'active';
  const subscriptionType = isActive ? 'premium' : 'free';
  const features = isActive 
    ? ['unlimited_projects', 'unlimited_clients', 'contracts', 'invoices', 'reports', 'integrations']
    : ['projects_limit_5', 'clients_limit_20', 'basic_dashboard'];
  
  // 更新 Custom Claims
  await admin.auth().setCustomUserClaims(firebaseUid, {
    subscription: subscriptionType,
    subscriptionStatus: subscription.status,
    stripeCustomerId: subscription.customer,
    features
  });
  
  // 更新 Firestore
  await db.collection('users').doc(firebaseUid).update({
    subscription: subscriptionType,
    subscriptionStatus: subscription.status,
    currentPeriodStart: new Date(subscription.current_period_start * 1000),
    currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
}

async function handleSubscriptionCanceled(subscription) {
  const customer = await stripe.customers.retrieve(subscription.customer);
  const firebaseUid = customer.metadata.firebase_uid;
  
  if (!firebaseUid) return;
  
  // 降級為免費用戶
  await admin.auth().setCustomUserClaims(firebaseUid, {
    subscription: 'free',
    subscriptionStatus: 'canceled',
    stripeCustomerId: subscription.customer,
    features: ['projects_limit_5', 'clients_limit_20', 'basic_dashboard']
  });
  
  await db.collection('users').doc(firebaseUid).update({
    subscription: 'free',
    subscriptionStatus: 'canceled',
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
}

async function handlePaymentSucceeded(invoice) {
  console.log('Payment succeeded for invoice:', invoice.id);
  
  if (invoice.subscription) {
    const subscription = await stripe.subscriptions.retrieve(invoice.subscription);
    await handleSubscriptionUpdated(subscription);
  }
}

async function handlePaymentFailed(invoice) {
  console.log('Payment failed for invoice:', invoice.id);
  
  const customer = await stripe.customers.retrieve(invoice.customer);
  const firebaseUid = customer.metadata.firebase_uid;
  
  if (!firebaseUid) return;
  
  // 通知用戶付款失敗
  await db.collection('notifications').add({
    userId: firebaseUid,
    type: 'payment_failed',
    title: 'Payment Failed',
    message: 'Your subscription payment failed. Please update your payment method.',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    read: false
  });
}

// 輔助函數
async function getOrCreateStripeCustomer(firebaseUid, email) {
  // 先檢查 Firestore 是否已有 Stripe 客戶 ID
  const userDoc = await db.collection('users').doc(firebaseUid).get();
  const userData = userDoc.data();
  
  if (userData?.stripeCustomerId) {
    try {
      return await stripe.customers.retrieve(userData.stripeCustomerId);
    } catch (error) {
      console.log('Stripe customer not found, creating new one');
    }
  }
  
  // 創建新的 Stripe 客戶
  const customer = await stripe.customers.create({
    email: email,
    metadata: {
      firebase_uid: firebaseUid
    }
  });
  
  // 更新 Firestore
  await db.collection('users').doc(firebaseUid).update({
    stripeCustomerId: customer.id,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  
  return customer;
}

// 獲取訂閱狀態的輔助函數
async function getSubscription(userId) {
  const userDoc = await db.collection('users').doc(userId).get();
  const userData = userDoc.data();
  
  if (!userData?.stripeCustomerId) {
    return { plan: 'free', status: 'active' };
  }
  
  const subscriptions = await stripe.subscriptions.list({
    customer: userData.stripeCustomerId,
    status: 'active',
    limit: 1
  });
  
  if (subscriptions.data.length === 0) {
    return { plan: 'free', status: 'active' };
  }
  
  const subscription = subscriptions.data[0];
  return {
    plan: 'premium',
    status: subscription.status,
    currentPeriodEnd: new Date(subscription.current_period_end * 1000)
  };
}

module.exports = router;

## 6. Firebase Firestore 資料結構 (全部資料)

### 6.1 完整資料結構設計
```javascript
// Firebase Collections 結構

// users/{userId} - 用戶基本資料
{
  displayName: "John Doe",
  email: "john@example.com", 
  photoURL: "https://...",
  subscription: "free", // free, premium
  subscriptionStatus: "active", // active, canceled, past_due
  features: [], // 功能權限列表
  businessInfo: {
    companyName: "John Doe Freelancing",
    ein: "12-3456789",
    address: "123 Main St, City, State 12345",
    phone: "(555) 123-4567"
  },
  limits: {
    projects: { current: 2, max: 5 }, // 免費用戶限制
    clients: { current: 8, max: 20 }
  },
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// projects/{projectId} - 專案資料 (所有用戶)
{
  userId: "user123",
  name: "Website Design Project", 
  client: {
    id: "client456", // 關聯到 clients 集合
    name: "Acme Corp",
    email: "client@acme.com",
    phone: "(555) 987-6543"
  },
  description: "Complete website redesign",
  budget: 5000,
  status: "active", // draft, active, completed, cancelled
  startDate: Timestamp,
  endDate: Timestamp,
  tasks: [
    {
      id: "task1",
      name: "Design mockups", 
      completed: false,
      dueDate: Timestamp
    }
  ],
  attachments: [], // Firebase Storage 檔案路徑
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// clients/{clientId} - 客戶資料 (所有用戶)
{
  userId: "user123",
  name: "Acme Corp",
  contactPerson: "Jane Smith",
  email: "jane@acme.com",
  phone: "(555) 123-4567", 
  address: "456 Business Ave, City, State",
  ein: "12-3456789", // 選填
  notes: "Important client notes",
  projects: ["project1", "project2"], // 關聯專案
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// contracts/{contractId} - 合約資料 (付費功能)
{
  userId: "user123", 
  projectId: "project123",
  contractNumber: "CNT-2025-001",
  title: "Website Development Contract",
  client: {
    companyName: "Acme Corp",
    contactPerson: "Jane Smith", 
    email: "jane@acme.com",
    address: "456 Business Ave",
    ein: "12-3456789"
  },
  freelancer: {
    name: "John Doe",
    email: "john@example.com",
    address: "123 Main St",
    ein: "98-7654321"
  },
  amount: 5000,
  terms: "Payment terms and project deliverables...",
  paymentSchedule: [
    { milestone: "Design Approval", amount: 1500, paid: false },
    { milestone: "Development Complete", amount: 3500, paid: false }
  ],
  status: "draft", // draft, sent, signed, completed
  signedDate: Timestamp,
  startDate: Timestamp,
  endDate: Timestamp,
  pdfUrl: "gs://bucket/contracts/contract123.pdf", // Storage 路徑
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// invoices/{invoiceId} - 發票資料 (付費功能)
{
  userId: "user123",
  contractId: "contract123", // 關聯合約
  clientId: "client456",
  invoiceNumber: "INV-2025-001",
  title: "Invoice for Website Development",
  issuer: { // 開票方資訊
    name: "John Doe Freelancing",
    email: "john@example.com", 
    address: "123 Main St, City, State",
    ein: "98-7654321",
    phone: "(555) 123-4567"
  },
  client: { // 收票方資訊
    companyName: "Acme Corp",
    contactPerson: "Jane Smith",
    email: "jane@acme.com",
    address: "456 Business Ave",
    ein: "12-3456789"
  },
  items: [
    {
      description: "Website Design & Development",
      quantity: 1,
      unitPrice: 5000,
      total: 5000
    }
  ],
  subtotal: 5000,
  taxRate: 8.25, // %
  taxAmount: 412.50,
  total: 5412.50,
  currency: "USD",
  status: "draft", // draft, sent, paid, overdue, cancelled
  issueDate: Timestamp,
  dueDate: Timestamp,
  paidDate: Timestamp, // 選填
  pdfUrl: "gs://bucket/invoices/invoice123.pdf",
  emailSentDate: Timestamp, // 選填
  notes: "Payment terms: Net 30 days",
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// reports/{reportId} - 報表資料 (付費功能)
{
  userId: "user123",
  type: "monthly_revenue", // monthly_revenue, project_summary, client_analysis
  title: "January 2025 Revenue Report",
  period: {
    start: Timestamp,
    end: Timestamp
  },
  data: {
    totalRevenue: 15000,
    projectsCompleted: 3,
    averageProjectValue: 5000,
    topClients: [
      { name: "Acme Corp", revenue: 8000 },
      { name: "Beta Inc", revenue: 7000 }
    ]
  },
  generatedAt: Timestamp,
  pdfUrl: "gs://bucket/reports/report123.pdf"
}
```

### 6.2 Firebase 配置 (firebase/config.js)
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCk-MJzCbjI2BiIKLgD1nn-49ZgBvA-Ywc",
  authDomain: "freelancer-crm-796e7.firebaseapp.com",
  projectId: "freelancer-crm-796e7",
  storageBucket: "freelancer-crm-796e7.firebasestorage.app",
  messagingSenderId: "70270289654",
  appId: "1:70270289654:web:3620e3d371d97731d90ed7"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export default app;
```

### 4.2 Firestore 資料結構設計
```javascript
// firebase/collections.js
// Collections Structure:

// users/{userId}
{
  displayName: "John Doe",
  email: "john@example.com",
  photoURL: "https://...",
  businessInfo: {
    companyName: "John Doe Freelancing",
    ein: "12-3456789",
    address: "123 Main St, City, State 12345",
    phone: "(555) 123-4567"
  },
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// projects/{projectId}
{
  userId: "user123",
  name: "Website Design Project",
  client: {
    name: "Acme Corp",
    email: "client@acme.com",
    phone: "(555) 987-6543",
    address: "456 Business Ave, City, State"
  },
  description: "Complete website redesign",
  budget: 5000,
  status: "active", // draft, active, completed, cancelled
  startDate: Timestamp,
  endDate: Timestamp,
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// contracts/{contractId}
{
  userId: "user123",
  projectId: "project123",
  contractNumber: "CNT-2025-001",
  client: { /* client info */ },
  freelancer: { /* freelancer info */ },
  amount: 5000,
  terms: "Payment terms and conditions...",
  status: "draft", // draft, sent, signed, completed
  signedDate: Timestamp,
  createdAt: Timestamp,
  updatedAt: Timestamp
}

// invoices/{invoiceId}
{
  userId: "user123",
  contractId: "contract123",
  invoiceNumber: "INV-2025-001",
  client: { /* client info */ },
  issuer: { /* issuer info */ },
  items: [
    {
      description: "Website Design",
      quantity: 1,
      unitPrice: 5000
    }
  ],
  subtotal: 5000,
  taxRate: 8.25,
  tax: 412.50,
  total: 5412.50,
  status: "sent", // draft, sent, paid, overdue
  issueDate: Timestamp,
  dueDate: Timestamp,
  paidDate: Timestamp,
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

### 4.3 Firestore 服務層
```javascript
// firebase/firestore.js
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  limit,
  onSnapshot,
  Timestamp 
} from 'firebase/firestore';
import { db } from './config';

// Generic CRUD operations
export class FirestoreService {
  constructor(collectionName) {
    this.collectionName = collectionName;
    this.collectionRef = collection(db, collectionName);
  }

  // Create document
  async create(data, userId) {
    const docData = {
      ...data,
      userId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    };
    
    const docRef = await addDoc(this.collectionRef, docData);
    return docRef.id;
  }

  // Get document by ID
  async getById(id) {
    const docRef = doc(db, this.collectionName, id);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() };
    }
    throw new Error('Document not found');
  }

  // Get all user documents
  async getAllByUser(userId, orderField = 'createdAt', orderDirection = 'desc') {
    const q = query(
      this.collectionRef,
      where('userId', '==', userId),
      orderBy(orderField, orderDirection)
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  }

  // Update document
  async update(id, data) {
    const docRef = doc(db, this.collectionName, id);
    await updateDoc(docRef, {
      ...data,
      updatedAt: Timestamp.now()
    });
  }

  // Delete document
  async delete(id) {
    const docRef = doc(db, this.collectionName, id);
    await deleteDoc(docRef);
  }

  // Real-time listener
  subscribeToUserDocuments(userId, callback, orderField = 'createdAt') {
    const q = query(
      this.collectionRef,
      where('userId', '==', userId),
      orderBy(orderField, 'desc')
    );

    return onSnapshot(q, (snapshot) => {
      const documents = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      callback(documents);
    });
  }
}

// Service instances
export const projectsService = new FirestoreService('projects');
export const contractsService = new FirestoreService('contracts');
export const invoicesService = new FirestoreService('invoices');
```

### 4.4 Firebase Storage 服務
```javascript
// firebase/storage.js
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from './config';

export class StorageService {
  // Upload PDF file
  async uploadPDF(file, userId, type, documentId) {
    const fileName = `${type}_${documentId}_${Date.now()}.pdf`;
    const storageRef = ref(storage, `users/${userId}/${type}s/${fileName}`);
    
    const snapshot = await uploadBytes(storageRef, file);
    const downloadURL = await getDownloadURL(snapshot.ref);
    
    return {
      url: downloadURL,
      fileName,
      path: snapshot.ref.fullPath
    };
  }

  // Delete file
  async deleteFile(filePath) {
    const fileRef = ref(storage, filePath);
    await deleteObject(fileRef);
  }
}

export const storageService = new StorageService();
```

### 4.5 錯誤處理策略
- Firebase Auth 錯誤碼處理
- Firestore 權限錯誤處理
- 網路連線錯誤重試機制
- 即時錯誤通知系統
- 離線狀態處理

### 4.6 即時資料同步
- 使用 onSnapshot 監聽 Firestore 變化
- 自動更新 UI 狀態
- 樂觀更新機制
- 衝突解決策略

## 6. 資料驗證規劃

### 6.1 表單驗證架構 (React Hook Form + Yup)
```javascript
// validation.js
import * as yup from 'yup';

export const projectSchema = yup.object({
  name: yup.string()
    .required('Project name is required')
    .min(2, 'Project name must be at least 2 characters')
    .max(100, 'Project name cannot exceed 100 characters'),
  client: yup.object({
    name: yup.string().required('Client name is required'),
    email: yup.string().email('Invalid email').required('Client email is required'),
    phone: yup.string().test('phone', 'Invalid US phone number', validatePhone),
    address: yup.string().max(200, 'Address cannot exceed 200 characters')
  }),
  description: yup.string()
    .max(500, 'Description cannot exceed 500 characters'),
  budget: yup.number()
    .positive('Budget must be greater than 0')
    .max(999999, 'Budget cannot exceed $999,999'),
  startDate: yup.date()
    .required('Start date is required'),
  endDate: yup.date()
    .min(yup.ref('startDate'), 'End date must be after start date')
    .required('End date is required'),
  status: yup.string()
    .oneOf(['draft', 'active', 'completed', 'cancelled'])
    .default('draft')
});

export const contractSchema = yup.object({
  projectId: yup.string().required('Project selection is required'),
  contractNumber: yup.string().required('Contract number is required'),
  client: yup.object({
    companyName: yup.string().required('Company name is required'),
    contactPerson: yup.string().required('Contact person is required'),
    email: yup.string().email('Invalid email').required('Email is required'),
    phone: yup.string().test('phone', 'Invalid US phone number', validatePhone),
    address: yup.string().required('Address is required'),
    ein: yup.string().test('ein', 'Invalid EIN format', validateEIN)
  }),
  amount: yup.number()
    .positive('Amount must be greater than 0')
    .required('Contract amount is required'),
  startDate: yup.date().required('Start date is required'),
  endDate: yup.date()
    .min(yup.ref('startDate'), 'End date must be after start date')
    .required('End date is required'),
  terms: yup.string()
    .min(10, 'Contract terms must be at least 10 characters')
    .required('Contract terms are required'),
  paymentMethod: yup.string()
    .oneOf(['check', 'wire_transfer', 'ach', 'credit_card'])
    .required('Payment method is required'),
  paymentTerms: yup.string().required('Payment terms are required')
});

export const invoiceSchema = yup.object({
  contractId: yup.string().required('Contract selection is required'),
  invoiceNumber: yup.string().required('Invoice number is required'),
  items: yup.array().of(
    yup.object({
      description: yup.string().required('Item description is required'),
      quantity: yup.number().positive('Quantity must be positive').required(),
      unitPrice: yup.number().positive('Unit price must be positive').required()
    })
  ).min(1, 'At least one item is required'),
  dueDate: yup.date()
    .min(new Date(), 'Due date cannot be in the past')
    .required('Due date is required'),
  taxRate: yup.number()
    .min(0, 'Tax rate cannot be negative')
    .max(100, 'Tax rate cannot exceed 100%')
    .default(0),
  notes: yup.string().max(500, 'Notes cannot exceed 500 characters')
});
```

### 6.2 即時驗證 Hook
```javascript
// hooks/useFormValidation.js
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';

export const useFormValidation = (schema, defaultValues = {}) => {
  const methods = useForm({
    resolver: yupResolver(schema),
    defaultValues,
    mode: 'onChange' // 即時驗證
  });

  return {
    ...methods,
    isValid: methods.formState.isValid,
    errors: methods.formState.errors,
    isDirty: methods.formState.isDirty
  };
};
```

### 6.3 客戶端資料格式驗證
```javascript
// utils/dataValidators.js
export const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const validatePhone = (phone) => {
  // US phone number validation
  // Accepts formats: (555) 123-4567, 555-123-4567, 555.123.4567, +1 555 123 4567
  const cleanPhone = phone.replace(/[\s\-\.\(\)\+]/g, '');
  
  // Check if it's a valid US phone number (10 digits or 11 with country code)
  if (cleanPhone.length === 10) {
    return /^[2-9]\d{2}[2-9]\d{2}\d{4}$/.test(cleanPhone);
  } else if (cleanPhone.length === 11 && cleanPhone.startsWith('1')) {
    const areaCode = cleanPhone.substring(1, 4);
    const exchange = cleanPhone.substring(4, 7);
    return /^[2-9]\d{2}$/.test(areaCode) && /^[2-9]\d{2}$/.test(exchange);
  }
  
  return false;
};

export const formatPhoneNumber = (phone) => {
  const cleaned = phone.replace(/\D/g, '');
  
  if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
  } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
    return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
  }
  
  return phone;
};

export const validateEIN = (ein) => {
  // US Employer Identification Number (EIN) validation
  // Format: XX-XXXXXXX
  const cleanEIN = ein.replace(/[-\s]/g, '');
  if (!/^\d{9}$/.test(cleanEIN)) return false;
  
  // Check valid prefixes (first two digits)
  const prefix = parseInt(cleanEIN.substring(0, 2));
  const validPrefixes = [
    10, 12, 20, 21, 22, 23, 25, 27, 30, 32, 33, 34, 35, 36, 37, 38, 39,
    40, 41, 42, 43, 44, 45, 46, 47, 48, 50, 51, 52, 53, 54, 55, 56, 57,
    58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 71, 72, 73, 74, 75, 76,
    77, 80, 81, 82, 83, 84, 85, 86, 87, 88, 90, 91, 92, 93, 94, 95, 98, 99
  ];
  
  return validPrefixes.includes(prefix);
};

export const validateSSN = (ssn) => {
  // US Social Security Number validation
  // Format: XXX-XX-XXXX
  const cleanSSN = ssn.replace(/[-\s]/g, '');
  if (!/^\d{9}$/.test(cleanSSN)) return false;
  
  // Invalid SSNs
  const area = cleanSSN.substring(0, 3);
  const group = cleanSSN.substring(3, 5);
  const serial = cleanSSN.substring(5, 9);
  
  return area !== '000' && area !== '666' && !area.startsWith('9') &&
         group !== '00' && serial !== '0000';
};

export const sanitizeHtml = (html) => {
  // 基本的 XSS 防護
  return html
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
};
```

### 6.4 表單錯誤顯示組件
```jsx
// components/FormError.js
const FormError = ({ error }) => {
  if (!error) return null;
  
  return (
    <div className="invalid-feedback d-block">
      <i className="bi bi-exclamation-triangle me-1"></i>
      {error.message}
    </div>
  );
};

// components/FormField.js
const FormField = ({ label, name, register, errors, ...props }) => {
  const hasError = errors[name];
  
  return (
    <div className="mb-3">
      <label className="form-label">{label}</label>
      <input 
        className={`form-control ${hasError ? 'is-invalid' : ''}`}
        {...register(name)}
        {...props}
      />
      <FormError error={hasError} />
    </div>
  );
};
```

## 7. 使用者體驗設計

### 7.1 Loading 狀態管理
```jsx
// components/LoadingSpinner.js
const LoadingSpinner = ({ size = 'md', text }) => (
  <div className="d-flex justify-content-center align-items-center">
    <div className={`spinner-border spinner-border-${size}`} role="status">
      <span className="visually-hidden">Loading...</span>
    </div>
    {text && <span className="ms-2">{text}</span>}
  </div>
);

// components/SkeletonLoader.js
const ProjectTableSkeleton = () => (
  <div className="table-responsive">
    <table className="table">
      <tbody>
        {[...Array(5)].map((_, i) => (
          <tr key={i}>
            <td><div className="placeholder col-6"></div></td>
            <td><div className="placeholder col-4"></div></td>
            <td><div className="placeholder col-3"></div></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
```

### 7.2 通知系統 (Toast)
```jsx
// components/NotificationToast.js
import { Toast } from 'react-bootstrap';

const NotificationToast = ({ show, onClose, type, title, message }) => (
  <Toast 
    show={show} 
    onClose={onClose} 
    delay={5000} 
    autohide
    className={`border-${type}`}
  >
    <Toast.Header className={`bg-${type} text-white`}>
      <i className={`bi bi-${type === 'success' ? 'check-circle' : 'exclamation-triangle'} me-2`}></i>
      <strong className="me-auto">{title}</strong>
    </Toast.Header>
    <Toast.Body>{message}</Toast.Body>
  </Toast>
);

// hooks/useNotification.js
export const useNotification = () => {
  const { addNotification } = useContext(NotificationContext);
  
  return {
    success: (title, message) => addNotification({ type: 'success', title, message }),
    error: (title, message) => addNotification({ type: 'danger', title, message }),
    info: (title, message) => addNotification({ type: 'info', title, message }),
    warning: (title, message) => addNotification({ type: 'warning', title, message })
  };
};
```

### 7.3 空狀態處理
```jsx
// components/EmptyState.js
const EmptyState = ({ icon, title, description, action }) => (
  <div className="text-center py-5">
    <i className={`bi ${icon} display-1 text-muted mb-3`}></i>
    <h4 className="text-muted">{title}</h4>
    <p className="text-muted mb-4">{description}</p>
    {action && (
      <button className="btn btn-primary" onClick={action.onClick}>
        <i className={`bi ${action.icon} me-2`}></i>
        {action.text}
      </button>
    )}
  </div>
);

// 使用範例
<EmptyState 
  icon="bi-briefcase"
  title="尚無專案"
  description="建立您的第一個專案來開始管理業務"
  action={{
    text: "新增專案",
    icon: "bi-plus-lg",
    onClick: () => setShowModal(true)
  }}
/>
```

### 7.4 確認對話框
```jsx
// components/ConfirmModal.js
const ConfirmModal = ({ show, onHide, onConfirm, title, message, type = 'danger' }) => (
  <Modal show={show} onHide={onHide} centered>
    <Modal.Header closeButton>
      <Modal.Title>
        <i className={`bi bi-exclamation-triangle text-${type} me-2`}></i>
        {title}
      </Modal.Title>
    </Modal.Header>
    <Modal.Body>{message}</Modal.Body>
    <Modal.Footer>
      <Button variant="secondary" onClick={onHide}>取消</Button>
      <Button variant={type} onClick={onConfirm}>確認</Button>
    </Modal.Footer>
  </Modal>
);

// hooks/useConfirm.js
export const useConfirm = () => {
  const [confirmState, setConfirmState] = useState({
    show: false,
    title: '',
    message: '',
    onConfirm: null
  });

  const confirm = (title, message) => {
    return new Promise((resolve) => {
      setConfirmState({
        show: true,
        title,
        message,
        onConfirm: resolve
      });
    });
  };

  return { confirm, confirmState, setConfirmState };
};
```

### 7.5 搜尋與篩選 UX
```jsx
// components/SearchAndFilter.js
const SearchAndFilter = ({ onSearch, onFilter, filters }) => (
  <div className="row mb-3">
    <div className="col-md-6">
      <div className="input-group">
        <input 
          type="text" 
          className="form-control" 
          placeholder="搜尋專案名稱或客戶..."
          onChange={(e) => onSearch(e.target.value)}
        />
        <button className="btn btn-outline-secondary">
          <i className="bi bi-search"></i>
        </button>
      </div>
    </div>
    <div className="col-md-6">
      <select 
        className="form-select" 
        onChange={(e) => onFilter(e.target.value)}
      >
        <option value="">所有狀態</option>
        <option value="active">進行中</option>
        <option value="completed">已完成</option>
        <option value="draft">草稿</option>
      </select>
    </div>
  </div>
);
```

### 7.6 分頁與無限滾動
```jsx
// components/Pagination.js
const Pagination = ({ currentPage, totalPages, onPageChange }) => (
  <nav aria-label="分頁導航">
    <ul className="pagination justify-content-center">
      <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
        <button 
          className="page-link" 
          onClick={() => onPageChange(currentPage - 1)}
        >
          上一頁
        </button>
      </li>
      {[...Array(totalPages)].map((_, i) => (
        <li key={i} className={`page-item ${currentPage === i + 1 ? 'active' : ''}`}>
          <button 
            className="page-link" 
            onClick={() => onPageChange(i + 1)}
          >
            {i + 1}
          </button>
        </li>
      ))}
      <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
        <button 
          className="page-link" 
          onClick={() => onPageChange(currentPage + 1)}
        >
          下一頁
        </button>
      </li>
    </ul>
  </nav>
);
```

✅ 使用者流程

Freelancer 登入 → 進入 Dashboard

Dashboard 顯示 KPI 卡片 + 最近專案 / 合約 / 發票

點擊專案 → 查看詳細資訊 (任務/檔案)

建立新專案 / 合約 / 發票 → 使用 Modal 表單填寫

合約 & 發票可生成 PDF → 下載或發送

## 8. Firebase 安全性配置

### 8.1 Firestore Security Rules (付費功能保護)
```javascript
// firestore.rules - 適用於 Firebase + Backend Server 架構
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // 檢查用戶付費狀態
    function isPremiumUser() {
      return request.auth != null 
        && request.auth.token.subscription == 'premium'
        && request.auth.token.subscriptionStatus == 'active';
    }
    
    // 檢查用戶是否有特定功能權限
    function hasFeatureAccess(feature) {
      return request.auth != null 
        && feature in request.auth.token.features;
    }
    
    // 檢查是否為後端服務器請求 (使用 Firebase Admin SDK)
    function isBackendRequest() {
      return request.auth != null && request.auth.token.admin == true;
    }
    
    // Users 集合 - 允許前端讀取，後端完全控制
    match /users/{userId} {
      // 前端：只能讀取自己的用戶資料
      allow read: if request.auth != null && request.auth.uid == userId;
      
      // 前端：只能更新基本資料 (不包括訂閱狀態)
      allow update: if request.auth.uid == userId
        && !('subscription' in request.resource.data.diff(resource.data).affectedKeys())
        && !('subscriptionStatus' in request.resource.data.diff(resource.data).affectedKeys())
        && !('stripeCustomerId' in request.resource.data.diff(resource.data).affectedKeys());
      
      // 後端：完全控制 (用於訂閱管理)
      allow read, write: if isBackendRequest();
    }
    
    // Projects - 基礎功能，前端可操作，但有數量限制
    match /projects/{projectId} {
      allow read, write, delete: if request.auth != null 
        && request.auth.uid == resource.data.userId;
      
      // 創建專案 - 前端檢查限制，後端也可創建
      allow create: if (request.auth != null 
        && request.auth.uid == request.resource.data.userId
        && (isPremiumUser() || 
            get(/databases/$(database)/documents/users/$(request.auth.uid)).data.projectCount < 5))
        || isBackendRequest();
    }
    
    // Clients - 基礎功能，前端可操作，有數量限制  
    match /clients/{clientId} {
      allow read, write, delete: if request.auth != null 
        && request.auth.uid == resource.data.userId;
      
      allow create: if (request.auth != null 
        && request.auth.uid == request.resource.data.userId
        && (isPremiumUser() || 
            get(/databases/$(database)/documents/users/$(request.auth.uid)).data.clientCount < 20))
        || isBackendRequest();
    }
    
    // Contracts - 付費功能，主要由後端管理
    match /contracts/{contractId} {
      // 前端：付費用戶可讀取自己的合約
      allow read: if request.auth != null 
        && request.auth.uid == resource.data.userId
        && hasFeatureAccess('contracts');
      
      // 後端：完全控制合約的 CRUD
      allow read, write, create, delete: if isBackendRequest();
      
      // 前端：只能更新狀態 (如標記為已簽署)
      allow update: if request.auth != null 
        && request.auth.uid == resource.data.userId
        && hasFeatureAccess('contracts')
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'signedDate', 'updatedAt']);
    }
    
    // Invoices - 付費功能，主要由後端管理
    match /invoices/{invoiceId} {
      // 前端：付費用戶可讀取自己的發票
      allow read: if request.auth != null 
        && request.auth.uid == resource.data.userId
        && hasFeatureAccess('invoices');
      
      // 後端：完全控制發票的 CRUD (PDF 生成、Email 發送等)
      allow read, write, create, delete: if isBackendRequest();
      
      // 前端：只能更新付款狀態
      allow update: if request.auth != null 
        && request.auth.uid == resource.data.userId
        && hasFeatureAccess('invoices')
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'paidDate', 'updatedAt']);
    }
    
    // Reports - 付費功能，完全由後端管理
    match /reports/{reportId} {
      // 前端：付費用戶只能讀取自己的報表
      allow read: if request.auth != null 
        && request.auth.uid == resource.data.userId
        && hasFeatureAccess('reports');
      
      // 後端：完全控制報表生成和管理
      allow read, write, create, delete: if isBackendRequest();
    }
    
    // Notifications - 系統通知
    match /notifications/{notificationId} {
      // 前端：只能讀取和更新已讀狀態
      allow read: if request.auth != null 
        && request.auth.uid == resource.data.userId;
      
      allow update: if request.auth != null 
        && request.auth.uid == resource.data.userId
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['read', 'readAt']);
      
      // 後端：可以創建通知
      allow create, delete: if isBackendRequest();
    }
    
    // Subscriptions 記錄 - 完全由後端管理
    match /subscriptions/{subscriptionId} {
      allow read: if request.auth != null 
        && request.auth.uid == resource.data.firebaseUid;
      
      allow read, write, create, delete: if isBackendRequest();
    }
    
    // 默認拒絕所有其他操作
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

### 8.2 Firebase Storage Security Rules
```javascript
// storage.rules
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // Users can only access files in their own directory
    match /users/{userId}/{allPaths=**} {
      allow read, write: if request.auth != null 
        && request.auth.uid == userId;
    }
    
    // Restrict file size (5MB max)
    match /users/{userId}/{type}/{fileName} {
      allow write: if request.auth != null 
        && request.auth.uid == userId
        && resource.size < 5 * 1024 * 1024;
    }
  }
}
```

### 8.3 Firebase Auth 配置與保護
```javascript
// firebase/auth.js
import { 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'firebase/auth';
import { auth } from './config';

export class AuthService {
  // Enhanced login with error handling
  static async login(email, password) {
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      
      // Log successful login (without sensitive data)
      console.log('User logged in:', { 
        uid: result.user.uid,
        email: result.user.email,
        timestamp: new Date().toISOString()
      });
      
      return result.user;
    } catch (error) {
      // Handle specific Firebase Auth errors
      switch (error.code) {
        case 'auth/user-not-found':
          throw new Error('No account found with this email');
        case 'auth/wrong-password':
          throw new Error('Invalid password');
        case 'auth/too-many-requests':
          throw new Error('Too many failed attempts. Try again later');
        default:
          throw new Error(error.message);
      }
    }
  }

  // Password reset
  static async resetPassword(email) {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      throw new Error('Failed to send password reset email');
    }
  }

  // Change password (requires re-authentication)
  static async changePassword(currentPassword, newPassword) {
    const user = auth.currentUser;
    if (!user) throw new Error('No authenticated user');

    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
    } catch (error) {
      throw new Error('Failed to change password');
    }
  }
}
```

### 8.2 XSS 防護
```javascript
// utils/security.js
import DOMPurify from 'dompurify';

// HTML 內容清理
export const sanitizeHtml = (dirty) => {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p', 'br'],
    ALLOWED_ATTR: []
  });
};

// URL 驗證
export const isValidUrl = (url) => {
  try {
    const urlObj = new URL(url);
    return ['http:', 'https:'].includes(urlObj.protocol);
  } catch {
    return false;
  }
};

// 檔案類型驗證
export const validateFileType = (file, allowedTypes) => {
  const fileType = file.type.toLowerCase();
  const fileExtension = file.name.split('.').pop().toLowerCase();
  
  return allowedTypes.includes(fileType) || 
         allowedTypes.includes(`.${fileExtension}`);
};

// 檔案大小限制
export const validateFileSize = (file, maxSizeMB = 5) => {
  return file.size <= maxSizeMB * 1024 * 1024;
};
```

### 8.4 環境變數與密鑰保護
```javascript
// .env (never commit to repository)
REACT_APP_FIREBASE_API_KEY=your-api-key
REACT_APP_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
REACT_APP_FIREBASE_PROJECT_ID=your-project-id
REACT_APP_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
REACT_APP_FIREBASE_MESSAGING_SENDER_ID=123456789
REACT_APP_FIREBASE_APP_ID=1:123456789:web:abcdef123456

// firebase/config.js - 使用環境變數
const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID
};
```

### 8.4 敏感資料處理
```javascript
// utils/dataProtection.js
// 信用卡號碼遮罩
export const maskCreditCard = (cardNumber) => {
  if (!cardNumber) return '';
  return cardNumber.replace(/\d(?=\d{4})/g, '*');
};

// Email 部分遮罩
export const maskEmail = (email) => {
  if (!email) return '';
  const [username, domain] = email.split('@');
  const maskedUsername = username.slice(0, 2) + '*'.repeat(username.length - 2);
  return `${maskedUsername}@${domain}`;
};

// 電話號碼遮罩
export const maskPhone = (phone) => {
  if (!phone) return '';
  return phone.replace(/(\d{3})\d{4}(\d{3})/, '$1****$2');
};

// 防止資料在 console 中洩漏
export const secureLog = (data, shouldLog = process.env.NODE_ENV === 'development') => {
  if (shouldLog && typeof data === 'object') {
    const sanitized = { ...data };
    const sensitiveFields = ['password', 'token', 'ssn', 'creditCard'];
    
    sensitiveFields.forEach(field => {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    });
    
    console.log(sanitized);
  }
};
```

### 8.5 Content Security Policy (CSP) Headers
```javascript
// 建議在 index.html 中加入
/*
<meta http-equiv="Content-Security-Policy" 
      content="default-src 'self'; 
               script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; 
               style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; 
               img-src 'self' data: https:; 
               connect-src 'self' https://api.yourdomain.com;">
*/
```

### 8.6 表單安全性
```jsx
// components/SecureForm.js
const SecureForm = ({ children, onSubmit, ...props }) => {
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // 防止重複提交
    const submitButton = e.target.querySelector('[type="submit"]');
    submitButton.disabled = true;
    
    try {
      await onSubmit(e);
    } finally {
      setTimeout(() => {
        submitButton.disabled = false;
      }, 1000); // 1秒後重新啟用
    }
  };

  return (
    <form 
      {...props} 
      onSubmit={handleSubmit}
      autoComplete="off" // 敏感表單關閉自動完成
    >
      {/* CSRF Token */}
      <input type="hidden" name="_token" value={getCsrfToken()} />
      {children}
    </form>
  );
};
```

### 8.7 權限管理
```javascript
// utils/permissions.js
export const USER_ROLES = {
  ADMIN: 'admin',
  FREELANCER: 'freelancer',
  CLIENT: 'client'
};

export const PERMISSIONS = {
  CREATE_PROJECT: 'create:project',
  EDIT_PROJECT: 'edit:project',
  DELETE_PROJECT: 'delete:project',
  VIEW_INVOICE: 'view:invoice',
  SEND_INVOICE: 'send:invoice'
};

export const hasPermission = (user, permission) => {
  if (!user || !user.permissions) return false;
  return user.permissions.includes(permission);
};

// hooks/usePermissions.js
export const usePermissions = () => {
  const { user } = useAuth();
  
  return {
    canCreateProject: hasPermission(user, PERMISSIONS.CREATE_PROJECT),
    canEditProject: hasPermission(user, PERMISSIONS.EDIT_PROJECT),
    canDeleteProject: hasPermission(user, PERMISSIONS.DELETE_PROJECT),
    canViewInvoice: hasPermission(user, PERMISSIONS.VIEW_INVOICE),
    canSendInvoice: hasPermission(user, PERMISSIONS.SEND_INVOICE)
  };
};
```

## 9. PDF 生成詳細規劃

### 9.1 PDF 生成技術選擇
**前端 PDF 生成：jsPDF + html2canvas**
```bash
npm install jspdf html2canvas
npm install @react-pdf/renderer  # 替代方案
```

### 9.2 合約 PDF 模板設計
```javascript
// utils/pdfTemplates.js
import jsPDF from 'jspdf';
import 'jspdf-autotable';

export const generateContractPDF = (contractData) => {
  const doc = new jsPDF();
  
  // 設定中文字體 (需要額外設定)
  doc.setFont('NotoSansCJK', 'normal');
  
  // 標題
  doc.setFontSize(20);
  doc.text('專案合約書', 105, 30, { align: 'center' });
  
  // 合約資訊
  doc.setFontSize(12);
  const startY = 50;
  
  doc.text('合約編號: ' + contractData.contractNumber, 20, startY);
  doc.text('簽約日期: ' + formatDate(contractData.signedDate), 20, startY + 10);
  doc.text('專案名稱: ' + contractData.projectName, 20, startY + 20);
  
  // 甲乙雙方資訊
  doc.text('甲方 (客戶):', 20, startY + 40);
  doc.text('公司名稱: ' + contractData.client.companyName, 30, startY + 50);
  doc.text('聯絡人: ' + contractData.client.contactPerson, 30, startY + 60);
  doc.text('電話: ' + contractData.client.phone, 30, startY + 70);
  doc.text('Email: ' + contractData.client.email, 30, startY + 80);
  
  doc.text('乙方 (接案方):', 20, startY + 100);
  doc.text('姓名/公司: ' + contractData.freelancer.name, 30, startY + 110);
  doc.text('電話: ' + contractData.freelancer.phone, 30, startY + 120);
  doc.text('Email: ' + contractData.freelancer.email, 30, startY + 130);
  
  // 專案詳細資訊表格
  const projectDetails = [
    ['專案描述', contractData.description],
    ['Contract Amount', formatCurrency(contractData.amount)],
    ['開始日期', formatDate(contractData.startDate)],
    ['完成日期', formatDate(contractData.endDate)],
    ['付款方式', contractData.paymentMethod],
    ['付款條件', contractData.paymentTerms]
  ];
  
  doc.autoTable({
    startY: startY + 150,
    head: [['項目', '內容']],
    body: projectDetails,
    styles: { font: 'NotoSansCJK', fontSize: 10 },
    columnStyles: { 0: { cellWidth: 40 }, 1: { cellWidth: 120 } }
  });
  
  // 合約條款
  const finalY = doc.lastAutoTable.finalY + 20;
  doc.text('合約條款:', 20, finalY);
  
  const terms = contractData.terms.split('\n');
  terms.forEach((term, index) => {
    doc.text(`${index + 1}. ${term}`, 20, finalY + 15 + (index * 10));
  });
  
  // 簽名欄
  const signY = finalY + terms.length * 10 + 30;
  doc.text('甲方簽名: ___________________', 20, signY);
  doc.text('日期: ___________', 150, signY);
  doc.text('乙方簽名: ___________________', 20, signY + 20);
  doc.text('日期: ___________', 150, signY + 20);
  
  return doc;
};
```

### 9.3 發票 PDF 模板設計
```javascript
export const generateInvoicePDF = (invoiceData) => {
  const doc = new jsPDF();
  
  // Title
  doc.setFontSize(24);
  doc.text('INVOICE', 105, 30, { align: 'center' });
  
  // 發票資訊
  doc.setFontSize(12);
  const headerY = 50;
  
  // Left side: Invoice Information
  doc.text('Invoice #: ' + invoiceData.invoiceNumber, 20, headerY);
  doc.text('Invoice Date: ' + formatDate(invoiceData.issueDate), 20, headerY + 10);
  doc.text('Due Date: ' + formatDate(invoiceData.dueDate), 20, headerY + 20);
  
  // Right side: Company Information
  doc.text('From:', 120, headerY);
  doc.text(invoiceData.issuer.name, 120, headerY + 10);
  doc.text(invoiceData.issuer.address, 120, headerY + 20);
  doc.text('EIN: ' + invoiceData.issuer.ein, 120, headerY + 30);
  
  // Bill To Information
  doc.text('Bill To:', 20, headerY + 50);
  doc.text(invoiceData.client.companyName, 20, headerY + 60);
  doc.text(invoiceData.client.address, 20, headerY + 70);
  doc.text('EIN: ' + invoiceData.client.ein, 20, headerY + 80);
  
  // 服務項目表格
  const tableData = invoiceData.items.map(item => [
    item.description,
    item.quantity.toString(),
    formatCurrency(item.unitPrice),
    formatCurrency(item.quantity * item.unitPrice)
  ]);
  
  doc.autoTable({
    startY: headerY + 100,
    head: [['Description', 'Quantity', 'Unit Price', 'Amount']],
    body: tableData,
    foot: [
      ['', '', 'Subtotal', formatCurrency(invoiceData.subtotal)],
      ['', '', 'Tax (' + invoiceData.taxRate + '%)', formatCurrency(invoiceData.tax)],
      ['', '', 'Total', formatCurrency(invoiceData.total)]
    ],
    styles: { font: 'NotoSansCJK', fontSize: 10 }
  });
  
  // Payment Information
  const paymentY = doc.lastAutoTable.finalY + 20;
  doc.text('Payment Information:', 20, paymentY);
  doc.text('Bank: ' + invoiceData.payment.bankName, 20, paymentY + 15);
  doc.text('Account Number: ' + invoiceData.payment.accountNumber, 20, paymentY + 25);
  doc.text('Account Name: ' + invoiceData.payment.accountName, 20, paymentY + 35);
  doc.text('Routing Number: ' + invoiceData.payment.routingNumber, 20, paymentY + 45);
  
  // Notes
  if (invoiceData.notes) {
    doc.text('Notes:', 20, paymentY + 65);
    doc.text(invoiceData.notes, 20, paymentY + 75);
  }
  
  return doc;
};
```

### 9.4 PDF 預覽與下載組件
```jsx
// components/PDFPreview.js
import { useState } from 'react';
import { Modal, Button } from 'react-bootstrap';

const PDFPreview = ({ show, onHide, pdfData, type }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [pdfUrl, setPdfUrl] = useState(null);
  
  const generatePDF = async () => {
    setIsGenerating(true);
    try {
      const doc = type === 'contract' 
        ? generateContractPDF(pdfData)
        : generateInvoicePDF(pdfData);
      
      const pdfBlob = doc.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      setPdfUrl(url);
    } catch (error) {
      console.error('PDF 生成失敗:', error);
    } finally {
      setIsGenerating(false);
    }
  };
  
  const downloadPDF = () => {
    const doc = type === 'contract' 
      ? generateContractPDF(pdfData)
      : generateInvoicePDF(pdfData);
    
    const filename = type === 'contract' 
      ? `contract-${pdfData.contractNumber}.pdf`
      : `invoice-${pdfData.invoiceNumber}.pdf`;
    
    doc.save(filename);
  };
  
  const sendByEmail = async () => {
    try {
      const doc = type === 'contract' 
        ? generateContractPDF(pdfData)
        : generateInvoicePDF(pdfData);
      
      const pdfBase64 = doc.output('datauristring');
      
      await apiClient.post('/email/send-pdf', {
        to: pdfData.client.email,
        subject: type === 'contract' ? '合約書' : '發票',
        pdfData: pdfBase64,
        filename: type === 'contract' 
          ? `contract-${pdfData.contractNumber}.pdf`
          : `invoice-${pdfData.invoiceNumber}.pdf`
      });
      
      // 顯示成功通知
    } catch (error) {
      console.error('Email 發送失敗:', error);
    }
  };
  
  return (
    <Modal show={show} onHide={onHide} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>
          {type === 'contract' ? '合約預覽' : '發票預覽'}
        </Modal.Title>
      </Modal.Header>
      
      <Modal.Body>
        {isGenerating ? (
          <div className="text-center p-5">
            <div className="spinner-border" role="status">
              <span className="visually-hidden">生成中...</span>
            </div>
            <p className="mt-3">正在生成 PDF...</p>
          </div>
        ) : pdfUrl ? (
          <embed src={pdfUrl} type="application/pdf" width="100%" height="600px" />
        ) : (
          <div className="text-center p-5">
            <Button variant="primary" onClick={generatePDF}>
              生成預覽
            </Button>
          </div>
        )}
      </Modal.Body>
      
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          關閉
        </Button>
        <Button variant="success" onClick={downloadPDF} disabled={!pdfUrl}>
          <i className="bi bi-download me-2"></i>
          下載 PDF
        </Button>
        <Button variant="primary" onClick={sendByEmail} disabled={!pdfUrl}>
          <i className="bi bi-envelope me-2"></i>
          發送 Email
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default PDFPreview;
```

### 9.5 PDF 樣式自訂
```javascript
// utils/pdfStyles.js
export const PDF_STYLES = {
  colors: {
    primary: '#0d6efd',
    secondary: '#6c757d',
    success: '#198754',
    danger: '#dc3545',
    warning: '#ffc107'
  },
  
  fonts: {
    title: { size: 20, weight: 'bold' },
    header: { size: 14, weight: 'bold' },
    body: { size: 11, weight: 'normal' },
    small: { size: 9, weight: 'normal' }
  },
  
  margins: {
    top: 20,
    right: 20,
    bottom: 20,
    left: 20
  }
};

// 工具函數
export const formatDate = (date, locale = 'en-US', options = {}) => {
  const defaultOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  };
  return new Date(date).toLocaleDateString(locale, { ...defaultOptions, ...options });
};

export const formatDateTime = (date, locale = 'en-US') => {
  return new Date(date).toLocaleString(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

export const formatCurrency = (amount, locale = 'en-US', currency = 'USD') => {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 2
  }).format(amount);
};

export const addWatermark = (doc, text = 'Draft') => {
  doc.setGState(doc.GState({ opacity: 0.2 }));
  doc.setTextColor(200, 200, 200);
  doc.setFontSize(50);
  doc.text(text, 105, 150, { align: 'center', angle: -45 });
  doc.setGState(doc.GState({ opacity: 1 }));
  doc.setTextColor(0, 0, 0);
};

## 10. 付費方案定價策略

### 10.1 方案設計
```javascript
// 定價方案
const pricingPlans = {
  free: {
    name: 'Free',
    price: 0,
    features: [
      '最多 5 個專案',
      '基礎客戶管理',
      '簡單儀表板',
      '社群支援'
    ],
    limits: {
      projects: 5,
      clients: 20,
      storage: 100 // MB
    }
  },
  premium: {
    name: 'Premium',
    price: 29,
    priceId: 'price_premium_monthly', // Stripe Price ID
    features: [
      '無限專案',
      '合約生成與管理',
      '發票生成與寄送',
      '進階報表分析',
      '優先客服支援',
      '第三方軟體整合'
    ],
    limits: {
      projects: -1, // unlimited
      clients: -1,
      storage: 5000 // 5GB
    }
  }
};
```

### 10.2 升級提示組件
```jsx
// components/UpgradePrompt.js
const UpgradePrompt = ({ feature, reason }) => {
  const { upgradeToPremuim } = useSubscription();
  
  const messages = {
    limit_reached: {
      title: 'Upgrade to Premium',
      message: 'You\'ve reached your project limit. Upgrade to create unlimited projects.',
      action: 'Upgrade Now'
    },
    feature_locked: {
      title: 'Premium Feature',
      message: `${feature} is only available for Premium subscribers.`,
      action: 'Upgrade to Premium'
    }
  };

  const msg = messages[reason] || messages.feature_locked;

  return (
    <div className="card border-warning">
      <div className="card-body text-center">
        <i className="bi bi-star display-4 text-warning mb-3"></i>
        <h4>{msg.title}</h4>
        <p className="text-muted mb-4">{msg.message}</p>
        
        <div className="d-grid gap-2">
          <button 
            className="btn btn-warning btn-lg"
            onClick={() => upgradeToPremuim('price_premium_monthly')}
          >
            <i className="bi bi-crown me-2"></i>
            {msg.action} - $29/month
          </button>
          
          <Link to="/pricing" className="btn btn-outline-secondary">
            View All Plans
          </Link>
        </div>
      </div>
    </div>
  );
};
```

## 11. 部署與環境配置

### 11.1 環境變數配置 (Firebase + Backend Server)
```bash
# Frontend (.env) - React 應用
REACT_APP_FIREBASE_API_KEY=AIzaSyCk-MJzCbjI2BiIKLgD1nn-49ZgBvA-Ywc
REACT_APP_FIREBASE_AUTH_DOMAIN=freelancer-crm-796e7.firebaseapp.com
REACT_APP_FIREBASE_PROJECT_ID=freelancer-crm-796e7
REACT_APP_FIREBASE_STORAGE_BUCKET=freelancer-crm-796e7.firebasestorage.app
REACT_APP_FIREBASE_MESSAGING_SENDER_ID=70270289654
REACT_APP_FIREBASE_APP_ID=1:70270289654:web:3620e3d371d97731d90ed7
REACT_APP_FIREBASE_MEASUREMENT_ID=G-HHZ0MN6ZGF

# 後端 API 配置
REACT_APP_API_BASE_URL=https://your-backend-server.com/api
REACT_APP_API_BASE_URL_DEV=http://localhost:3001/api

# Stripe 前端配置
REACT_APP_STRIPE_PUBLISHABLE_KEY=pk_live_...
REACT_APP_STRIPE_PUBLISHABLE_KEY_TEST=pk_test_...

# 後端 Express Server (.env)
NODE_ENV=production
PORT=3001

# Firebase Admin SDK (後端)
FIREBASE_PROJECT_ID=freelancer-crm-796e7
GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account-key.json

# Stripe 後端配置  
STRIPE_SECRET_KEY=sk_live_...
STRIPE_SECRET_KEY_TEST=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Email 服務 (Nodemailer)
EMAIL_SERVICE=gmail
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password

# 前端 URL (用於 Stripe 重定向)
FRONTEND_URL=https://your-frontend-domain.com
FRONTEND_URL_DEV=http://localhost:3000

# 安全性
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
CORS_ORIGIN=https://your-frontend-domain.com
```

### 11.2 Firebase Service Account 配置
```json
// firebase-service-account.json (生產環境，不要提交到 Git)
{
  "type": "service_account",
  "project_id": "freelancer-crm-796e7",
  "private_key_id": "key-id",
  "private_key": "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk-xxxxx@freelancer-crm-796e7.iam.gserviceaccount.com",
  "client_id": "client-id",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs"
}
```

### 11.3 package.json 配置
```json
// Backend package.json
{
  "name": "freelancer-crm-backend",
  "version": "1.0.0",
  "description": "Freelancer CRM Backend Server",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "test": "jest"
  },
  "dependencies": {
    "express": "^4.18.2",
    "firebase-admin": "^12.0.0",
    "stripe": "^14.0.0",
    "cors": "^2.8.5",
    "helmet": "^7.1.0",
    "express-rate-limit": "^7.1.5",
    "puppeteer": "^21.5.2",
    "nodemailer": "^6.9.7",
    "dotenv": "^16.3.1"
  },
  "devDependencies": {
    "nodemon": "^3.0.1",
    "jest": "^29.7.0"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}

// Frontend package.json
{
  "name": "freelancer-crm-frontend", 
  "version": "1.0.0",
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "firebase": "^10.7.1",
    "react-firebase-hooks": "^5.1.1",
    "react-router-dom": "^6.8.1",
    "react-hook-form": "^7.48.2",
    "bootstrap": "^5.3.2",
    "axios": "^1.6.2",
    "@stripe/stripe-js": "^2.2.0"
  }
}
```

### 11.4 部署架構 (Firebase + Backend Server)
```yaml
# 架構概覽:
# Frontend: Firebase Hosting (靜態檔案)
# Backend: Railway / Render / DigitalOcean (Express Server)
# Database: Firebase Firestore (資料庫)
# File Storage: Firebase Storage (PDF、附件)
# Authentication: Firebase Auth (認證)
# Payments: Stripe (付費處理)

# docker-compose.yml (本地開發)
version: '3.8'
services:
  frontend:
    build: 
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      - REACT_APP_API_BASE_URL=http://localhost:3001/api
      - REACT_APP_STRIPE_PUBLISHABLE_KEY=${STRIPE_PUBLISHABLE_KEY_TEST}
    volumes:
      - ./frontend:/app
      - /app/node_modules
    command: npm start

  backend:
    build: 
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=development
      - PORT=3001
      - FIREBASE_PROJECT_ID=freelancer-crm-796e7
      - STRIPE_SECRET_KEY=${STRIPE_SECRET_KEY_TEST}
      - FRONTEND_URL=http://localhost:3000
      - EMAIL_USER=${EMAIL_USER}
      - EMAIL_PASS=${EMAIL_PASS}
    volumes:
      - ./backend:/app
      - /app/node_modules
      - ./firebase-service-account.json:/app/firebase-service-account.json
    command: npm run dev
    depends_on:
      - redis

  # Redis for session/cache (optional)
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data

volumes:
  redis_data:
```

### 11.5 Dockerfile 配置
```dockerfile
# Frontend Dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
FROM nginx:alpine
COPY --from=0 /app/build /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

# Backend Dockerfile  
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3001
USER node
CMD ["npm", "start"]
```

### 11.6 部署指令
```bash
# Firebase Hosting 部署 (Frontend)
npm run build
firebase deploy --only hosting

# Backend 部署到 Railway
railway login
railway link
railway up

# 或部署到 Render
git push origin main  # 自動部署

# 本地測試
docker-compose up --build
```

## 12. 開發流程建議

### 12.1 階段性開發 (Firebase + Backend Server 架構)
```
Phase 1: 免費版 MVP (3-4 週)
✓ Firebase Auth 認證系統
✓ Firestore 基礎資料結構  
✓ React 前端基礎架構
✓ 基礎專案管理 (限制 5 個)
✓ 簡單客戶管理 (限制 20 個)  
✓ 基礎儀表板
✓ Firebase Hosting 部署

Phase 2: Backend Server + Stripe (2-3 週)
✓ Express.js 後端 Server 搭建
✓ Firebase Admin SDK 整合
✓ JWT Token 驗證中間件
✓ Stripe 付費整合 (Checkout + Webhooks)
✓ Custom Claims 權限系統
✓ 後端 API 路由基礎架構

Phase 3: 付費功能開發 (3-4 週)  
✓ 合約生成系統 (Backend API + Puppeteer)
✓ 發票管理系統 (Backend + Firestore)
✓ PDF 生成 (Puppeteer + Firebase Storage)
✓ Email 發送功能 (Nodemailer)
✓ 進階報表 API (收益/專案/客戶分析)
✓ 訂閱管理 (Stripe Customer Portal)

Phase 4: 安全性與部署 (2-3 週)
✓ Firestore Security Rules 完善 (Frontend + Backend 權限)
✓ Firebase Storage Rules 設定
✓ 後端 Server 安全配置 (CORS, Helmet, Rate Limiting)
✓ 生產環境部署 (Frontend + Backend)
✓ 監控與日誌系統
✓ 錯誤處理與容錯機制

Phase 5: 優化與擴展 (1-2 週)
✓ API 性能優化
✓ 前端 Loading 狀態優化
✓ 缓存策略實施
✓ SEO 優化
✓ 使用者體驗改善
✓ 移動端響應式優化
```

## 13. 純 Firebase 架構優勢

### 🔥 **技術優勢**
- **統一技術棧**: 所有功能都在 Firebase 生態系統
- **即時同步**: Firestore 天然支援即時資料更新
- **自動擴展**: Firebase 自動處理負載和擴展
- **內建安全**: Security Rules 提供細緻權限控制

### 💰 **付費功能完全保護**
```
前端檢查 (UI 隱藏) 
    ↓
Custom Claims 驗證 (Token 層)
    ↓  
Firestore Rules 檢查 (資料層)
    ↓
Firebase Functions 驗證 (業務邏輯層)
```

### 🚀 **開發與維護優勢**
- **更簡單的架構**: 只需管理一個平台
- **更快的開發速度**: 不需要管理多個服務
- **更低的維護成本**: Firebase 處理基礎設施
- **更好的整合**: 所有 Firebase 服務無縫整合

### 🛡️ **安全性保證**
- **Custom Claims 不可偽造**: 只能由 Admin SDK 設置
- **Firestore Rules 服務端執行**: 前端無法繞過
- **Functions 服務端運行**: 業務邏輯完全保護
- **Stripe Webhook 驗證**: 付費狀態同步安全可靠

這個純 Firebase 架構讓您擁有企業級的安全性，同時保持開發的簡潔性！
```