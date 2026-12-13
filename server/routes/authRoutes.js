const { Router } = require('express');
const { fetchUser } = require('../middlewares/fetchUser');
const authController = require('../controllers/authController');

const router = Router();

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/me', fetchUser, authController.getMe);
router.put('/profile', fetchUser, authController.updateProfile);

module.exports = router;
