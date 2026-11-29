const express = require('express');
const router = express.Router();
const smmController = require('../controllers/smmController');
const { authenticate, requireAdmin } = require('../middleware/auth');

router.use(authenticate);

// Contracts
router.get('/contracts', smmController.getContracts);
router.get('/contracts/:id', smmController.getContractById);
router.post('/contracts', requireAdmin, smmController.createContract);

// Calendars and Items
router.get('/calendars/:calendarId', smmController.getCalendar);
router.post('/calendars/:calendarId/items', smmController.createContentItem);
router.put('/items/:id', smmController.updateContentItem);
router.patch('/items/:id/status', smmController.updateItemStatus);
router.post('/items/:id/feedback', smmController.postItemFeedback);

module.exports = router;
