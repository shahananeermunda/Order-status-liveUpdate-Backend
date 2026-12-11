const orderStore = require('../data/orderStore');

function isRequestBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body);
}

async function broadcastAdminOrders(request) {
  const io = request.app.get('io');
  if (!io) {
    return;
  }

  io.to('admin-dashboard').emit('orders-list', orderStore.listOrders());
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
    const orders = orderStore.listOrders();
    response.json({ success: true, data: orders });
  } catch (error) {
    next(error);
  }
}

async function listCustomerOrders(request, response, next) {
  try {
    const orders = orderStore.findOrdersByCustomerName(
      request.session.customerName,
    );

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
    const order = orderStore.findOrderById(
      request.params.orderId.toUpperCase(),
    );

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

async function updateOrder(request, response, next) {
  try {
    if (!isRequestBody(request.body)) {
      response.status(400).json({
        success: false,
        message: 'Provide order changes in the request body.',
      });
      return;
    }

    if (
      Object.keys(request.body).length !== 1 ||
      typeof request.body.status !== 'string' ||
      !orderStore.orderStatuses.includes(request.body.status)
    ) {
      response.status(400).json({
        success: false,
        message: 'Choose a valid order status.',
      });
      return;
    }

    const order = orderStore.updateOrderStatus(
      request.params.orderId.toUpperCase(),
      request.body.status,
    );

    if (!order) {
      response.status(404).json({
        success: false,
        message: 'That order does not exist.',
      });
      return;
    }

    await broadcastOrderUpdate(request, order);

    response.json({
      success: true,
      message: `Order ${order.orderId} is now ${order.status}.`,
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
  updateOrder,
};
