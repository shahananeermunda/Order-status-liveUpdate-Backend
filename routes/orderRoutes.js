const express = require('express');
const requireRole = require('../middleware/auth');
const {
  listOrders,
  listCustomerOrders,
  getOrder,
  updateOrder,
} = require('../controllers/orderController');

const router = express.Router();

router.get('/mine', requireRole('customer'), listCustomerOrders);
router.get('/', requireRole('admin'), listOrders);
router.get('/:orderId', requireRole('admin'), getOrder);
router.patch('/:orderId', requireRole('admin'), updateOrder);

module.exports = router;
