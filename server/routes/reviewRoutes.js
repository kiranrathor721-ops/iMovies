const { Router } = require('express');
const { fetchUser } = require('../middlewares/fetchUser');
const reviewController = require('../controllers/reviewController');

const router = Router();

router.get('/movie/:movieId', reviewController.listByMovie);
router.post('/', fetchUser, reviewController.createReview);

module.exports = router;
