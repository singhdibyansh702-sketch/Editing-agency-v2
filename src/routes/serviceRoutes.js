const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');
const { authenticate, requireAdmin } = require('../middleware/auth');

// Public or authenticated catalogue viewing
router.get('/', authenticate, serviceController.getServices);
router.get('/packages/:id', authenticate, serviceController.getPackageById);

// Admin package moderation
router.post('/packages', authenticate, requireAdmin, serviceController.createPackage);
router.put('/packages/:id', authenticate, requireAdmin, serviceController.updatePackage);

// Skills management
router.get('/team-skills', authenticate, serviceController.getTeamSkills);
router.post('/team-skills', authenticate, requireAdmin, serviceController.updateTeamSkills);

module.exports = router;
