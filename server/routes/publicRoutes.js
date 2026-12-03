const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');

router.get('/landing', publicController.getPublicLandingData);
router.get('/classes', publicController.getAllClasses);
router.get('/classes/:idOrSlug', publicController.getClassPublicDetail);

module.exports = router;
