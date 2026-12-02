const express = require('express');
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/authController');
const requireAuth = require('../middleware/authMiddleware');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please wait 15 minutes and try again.' }
});

router.post('/register', authLimiter, controller.register);
router.post('/login', authLimiter, controller.login);
router.post('/email-otp', authLimiter, controller.sendEmailOtp);
router.post('/verify-email-otp', authLimiter, controller.verifyEmailOtp);
router.post('/resend-verification', authLimiter, controller.resendVerification);
router.post('/reset-password', authLimiter, controller.resetPassword);
router.get('/me', requireAuth, controller.currentUser);
router.patch('/profile', requireAuth, controller.updateProfile);

module.exports = router;
