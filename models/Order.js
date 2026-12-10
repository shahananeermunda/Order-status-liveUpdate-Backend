const mongoose = require('mongoose');

const orderStatuses = [
  'Order Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: [true, 'Order ID is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      minlength: 4,
      maxlength: 40,
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required.'],
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    productName: {
      type: String,
      required: [true, 'Product name is required.'],
      trim: true,
      minlength: 1,
      maxlength: 150,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required.'],
      min: [1, 'Quantity must be at least 1.'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be a whole number.',
      },
    },
    status: {
      type: String,
      enum: {
        values: orderStatuses,
        message: 'Choose a valid order status.',
      },
      default: 'Order Placed',
      required: true,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Order', orderSchema);
module.exports.orderStatuses = orderStatuses;
