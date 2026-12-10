const Order = require('../models/Order');
const SeedState = require('../models/SeedState');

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

async function seedSampleOrders() {
  const seedStateId = 'initial-sample-orders-v1';
  const seeded = await SeedState.exists({ _id: seedStateId });

  if (seeded) {
    return;
  }

  const existingOrders = await Order.estimatedDocumentCount();
  if (existingOrders === 0) {
    await Order.insertMany(sampleOrders);
    console.log('Added the initial sample orders.');
  }

  await SeedState.create({ _id: seedStateId });
}

module.exports = seedSampleOrders;
