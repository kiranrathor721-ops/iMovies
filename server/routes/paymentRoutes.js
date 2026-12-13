const { Router } = require('express');
const { fetchUser } = require('../middlewares/fetchUser');
const paymentController = require('../controllers/paymentController');

const router = Router();

router.get('/config', paymentController.getConfig);
router.post('/create-order', fetchUser, paymentController.createOrder);
router.post('/authorize-sandbox', fetchUser, paymentController.authorizeSandbox);
router.post('/verify', fetchUser, paymentController.verifyAndFinalize);
router.get('/history', fetchUser, paymentController.getHistory);

module.exports = router;
