const { randomBytes } = require('crypto');
const Order = require('../models/Order');

function isRequestBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body);
}

async function broadcastAdminOrders(request) {
  const io = request.app.get('io');
  if (!io) {
    return;
  }

  const orders = await Order.find().sort({ createdAt: -1 }).lean();
  io.to('admin-dashboard').emit('orders-list', orders);
}

async function broadcastOrderUpdate(request, order) {
  const io = request.app.get('io');
  if (!io) {
    return;
  }

  io.to(`customer:${order.customerName.toLowerCase()}`).emit(
    'order-status-updated',
    order,
  );
  await broadcastAdminOrders(request);
}

async function listOrders(request, response, next) {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).lean();
    response.json({ success: true, data: orders });
  } catch (error) {
    next(error);
  }
}

async function listCustomerOrders(request, response, next) {
  try {
    const orders = await Order.find({
      customerName: request.session.customerName,
    })
      .sort({ createdAt: -1 })
      .lean();

    response.json({
      success: true,
      data: {
        customerName: request.session.customerName,
        orders,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getOrder(request, response, next) {
  try {
    const order = await Order.findOne({
      orderId: request.params.orderId.toUpperCase(),
    }).lean();

    if (!order) {
      response.status(404).json({
        success: false,
        message: 'That order does not exist.',
      });
      return;
    }

    response.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
}

async function createOrder(request, response, next) {
  try {
    if (!isRequestBody(request.body)) {
      response.status(400).json({
        success: false,
        message: 'Provide order details in the request body.',
      });
      return;
    }

    const { orderId, customerName, productName, quantity, status } =
      request.body;
    const order = await Order.create({
      orderId:
        typeof orderId === 'string' && orderId.trim()
          ? orderId
          : `ORD-${randomBytes(3).toString('hex').toUpperCase()}`,
      customerName,
      productName,
      quantity,
      status,
    });

    await broadcastAdminOrders(request);
    response.status(201).json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
}

async function updateOrder(request, response, next) {
  try {
    if (!isRequestBody(request.body)) {
      response.status(400).json({
        success: false,
        message: 'Provide order changes in the request body.',
      });
      return;
    }

    const allowedFields = [
      'customerName',
      'productName',
      'quantity',
      'status',
    ];
    const update = {};

    for (const [field, value] of Object.entries(request.body)) {
      if (!allowedFields.includes(field)) {
        response.status(400).json({
          success: false,
          message: `The ${field} field cannot be updated.`,
        });
        return;
      }
      update[field] = value;
    }

    if (Object.keys(update).length === 0) {
      response.status(400).json({
        success: false,
        message: 'Provide at least one valid order field to update.',
      });
      return;
    }

    const order = await Order.findOneAndUpdate(
      { orderId: request.params.orderId.toUpperCase() },
      update,
      { new: true, runValidators: true },
    ).lean();

    if (!order) {
      response.status(404).json({
        success: false,
        message: 'That order does not exist.',
      });
      return;
    }

    if (Object.prototype.hasOwnProperty.call(update, 'status')) {
      await broadcastOrderUpdate(request, order);
    } else {
      await broadcastAdminOrders(request);
    }

    response.json({
      success: true,
      message: `Order ${order.orderId} is now ${order.status}.`,
      data: order,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteOrder(request, response, next) {
  try {
    const order = await Order.findOneAndDelete({
      orderId: request.params.orderId.toUpperCase(),
    }).lean();

    if (!order) {
      response.status(404).json({
        success: false,
        message: 'That order does not exist.',
      });
      return;
    }

    await broadcastAdminOrders(request);

    response.json({
      success: true,
      message: `Order ${order.orderId} was deleted.`,
      data: order,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listOrders,
  listCustomerOrders,
  getOrder,
  createOrder,
  updateOrder,
  deleteOrder,
};
