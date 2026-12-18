const express = require('express');
const limits = require('../middleware/rateLimits');
const { createRemovalRequest } = require('../controllers/removalController');

const router = express.Router();

// No sign-in needed (TAKE IT DOWN Act): the person shown may not have an account
router.post('/', limits.removalRequests, createRemovalRequest);

module.exports = router;
