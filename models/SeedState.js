const mongoose = require('mongoose');

const seedStateSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('SeedState', seedStateSchema);
