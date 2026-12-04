const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');
const { validateRequest, z } = require('../middleware/validate');

const idOrSlugParams = z.object({
  idOrSlug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-zA-Z0-9-]+$/, 'Invalid class identifier'),
});

router.get('/landing', publicController.getPublicLandingData);
router.get('/classes', publicController.getAllClasses);
router.get('/classes/:idOrSlug', validateRequest({ params: idOrSlugParams }), publicController.getClassPublicDetail);

module.exports = router;
