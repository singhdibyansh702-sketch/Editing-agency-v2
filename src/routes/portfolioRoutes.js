const express = require('express');
const router = express.Router();
const portfolioController = require('../controllers/portfolioController');
const { authenticate, requireAdmin } = require('../middleware/auth');

// All portfolio & showcase endpoints require authentication
router.use(authenticate);

// 1. Showcase Requests (must come before /:id parameter)
router.get('/requests', portfolioController.getShowcaseRequests);
router.post('/requests', portfolioController.createShowcaseRequest);
router.put('/requests/:id', requireAdmin, portfolioController.updateShowcaseRequest);
router.delete('/requests/:id', portfolioController.deleteShowcaseRequest);

// 2. Portfolio Items
router.get('/', portfolioController.getPortfolioItems);
router.post('/', portfolioController.createPortfolioItem);
router.get('/:id', portfolioController.getPortfolioItemById);
router.put('/:id', portfolioController.updatePortfolioItem);
router.delete('/:id', portfolioController.deletePortfolioItem);

module.exports = router;
