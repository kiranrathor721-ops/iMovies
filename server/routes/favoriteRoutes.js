const { Router } = require('express');
const { fetchUser } = require('../middlewares/fetchUser');
const favoriteController = require('../controllers/favoriteController');

const router = Router();

router.get('/', fetchUser, favoriteController.listFavorites);
router.post('/toggle', fetchUser, favoriteController.toggleFavorite);

module.exports = router;
