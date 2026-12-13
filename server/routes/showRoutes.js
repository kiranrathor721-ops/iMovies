const { Router } = require('express');
const { fetchUser, requireAdmin } = require('../middlewares/fetchUser');
const showController = require('../controllers/showController');

const router = Router();

router.get('/', showController.listShows);
router.get('/:id', showController.getShowById);
router.post('/', fetchUser, requireAdmin, showController.createShow);
router.delete('/:id', fetchUser, requireAdmin, showController.deleteShow);

module.exports = router;
