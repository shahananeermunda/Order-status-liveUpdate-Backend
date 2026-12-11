const orderStatuses = [
  'Order Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const sampleOrders = [
  {
    orderId: 'ORD-1001',
    customerName: 'Alex Morgan',
    productName: 'Wireless Headphones',
    quantity: 1,
    status: 'Confirmed',
  },
  {
    orderId: 'ORD-1002',
    customerName: 'Jamie Lee',
    productName: 'Everyday Backpack',
    quantity: 2,
    status: 'Order Placed',
  },
  {
    orderId: 'ORD-1003',
    customerName: 'Taylor Kim',
    productName: 'Ceramic Coffee Set',
    quantity: 1,
    status: 'Packed',
  },
];

const startedAt = Date.now();
const orders = sampleOrders.map((order, index) => {
  const createdAt = new Date(startedAt + index);
  return { ...order, createdAt, updatedAt: createdAt };
});

function listOrders() {
  return [...orders]
    .sort((left, right) => right.createdAt - left.createdAt)
    .map((order) => ({ ...order }));
}

function findOrderById(orderId) {
  const order = orders.find((item) => item.orderId === orderId);
  return order ? { ...order } : null;
}

function findOrdersByCustomerName(customerName) {
  const normalizedName = customerName.toLowerCase();
  return listOrders().filter(
    (order) => order.customerName.toLowerCase() === normalizedName,
  );
}

function findCustomerByName(customerName) {
  const normalizedName = customerName.trim().toLowerCase();
  const order = orders.find(
    (item) => item.customerName.toLowerCase() === normalizedName,
  );
  return order ? { customerName: order.customerName } : null;
}

function updateOrderStatus(orderId, status) {
  const order = orders.find((item) => item.orderId === orderId);
  if (!order) {
    return null;
  }

  order.status = status;
  order.updatedAt = new Date();
  return { ...order };
}

module.exports = {
  orderStatuses,
  listOrders,
  findOrderById,
  findOrdersByCustomerName,
  findCustomerByName,
  updateOrderStatus,
};
