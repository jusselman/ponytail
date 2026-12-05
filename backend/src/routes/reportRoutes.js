const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const limits = require('../middleware/rateLimits');
const { createReport } = require('../controllers/reportController');

// Send a report (or a Report a Problem message). Reviewing is done by the team
// with backend/scripts/reviewReports.js; there is no API for acting on reports.
router.post('/', requireAuth, limits.reports, createReport);

module.exports = router;
