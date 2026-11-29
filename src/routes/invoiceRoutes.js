const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const { authenticate, requireAdmin } = require('../middleware/auth');

router.use(authenticate);

// Invoices
router.get('/', invoiceController.getInvoices);
router.get('/:id', invoiceController.getInvoiceById);
router.get('/:id/download', invoiceController.downloadInvoiceHtml);
router.post('/generate', requireAdmin, invoiceController.generateInvoice);

module.exports = router;
