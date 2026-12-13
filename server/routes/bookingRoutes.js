const { Router } = require('express');
const { fetchUser } = require('../middlewares/fetchUser');
const bookingController = require('../controllers/bookingController');

const router = Router();

router.get('/mine', fetchUser, bookingController.listMyBookings);
router.post('/', fetchUser, bookingController.createBooking);
router.patch('/:id/cancel', fetchUser, bookingController.cancelBooking);
router.patch('/:id/reschedule', fetchUser, bookingController.rescheduleBooking);

module.exports = router;
