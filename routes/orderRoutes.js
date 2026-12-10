const express = require('express');
const requireRole = require('../middleware/auth');
const {
  listOrders,
  listCustomerOrders,
  getOrder,
  createOrder,
  updateOrder,
  deleteOrder,
} = require('../controllers/orderController');

const router = express.Router();

router.get('/mine', requireRole('customer'), listCustomerOrders);
router.get('/', requireRole('admin'), listOrders);
router.get('/:orderId', requireRole('admin'), getOrder);
router.post('/', requireRole('admin'), createOrder);
router.patch('/:orderId', requireRole('admin'), updateOrder);
router.delete('/:orderId', requireRole('admin'), deleteOrder);

module.exports = router;
