const { Router } = require('express');
const { fetchUser, requireAdmin } = require('../middlewares/fetchUser');
const movieController = require('../controllers/movieController');

const router = Router();

router.get('/', movieController.listMovies);
router.get('/:id', movieController.getMovieById);
router.post('/', fetchUser, requireAdmin, movieController.createMovie);
router.delete('/:id', fetchUser, requireAdmin, movieController.deleteMovie);

module.exports = router;
