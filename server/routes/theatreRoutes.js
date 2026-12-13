const { Router } = require('express');
const { fetchUser, requireAdmin } = require('../middlewares/fetchUser');
const theatreController = require('../controllers/theatreController');

const router = Router();

router.get('/', theatreController.listTheatres);
router.post('/', fetchUser, requireAdmin, theatreController.createTheatre);
router.delete('/:id', fetchUser, requireAdmin, theatreController.deleteTheatre);

module.exports = router;
