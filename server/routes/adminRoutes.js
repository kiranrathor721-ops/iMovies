const { Router } = require('express');
const { fetchUser, requireAdmin } = require('../middlewares/fetchUser');
const adminController = require('../controllers/adminController');

const router = Router();

router.get('/status', adminController.getStatus);
router.post('/bootstrap', adminController.bootstrap);
router.post('/login', adminController.login);
router.get('/overview', fetchUser, requireAdmin, adminController.getOverview);
router.get('/users', fetchUser, requireAdmin, adminController.getUsers);
router.get('/bookings', fetchUser, requireAdmin, adminController.getBookings);
router.patch('/bookings/:id/cancel', fetchUser, requireAdmin, adminController.cancelBooking);
router.get('/reviews', fetchUser, requireAdmin, adminController.getReviews);
router.patch('/reviews/:id/status', fetchUser, requireAdmin, adminController.updateReviewStatus);
router.delete('/reviews/:id', fetchUser, requireAdmin, adminController.deleteReview);

module.exports = router;
