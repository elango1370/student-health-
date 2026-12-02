const mongoose = require('mongoose');

// Atomic counters used to generate human-friendly IDs (STU001, DOC001).
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
const Counter = mongoose.model('Counter', counterSchema);

Counter.nextId = async function nextId(prefix) {
  const c = await Counter.findOneAndUpdate({ _id: prefix }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `${prefix}${String(c.seq).padStart(3, '0')}`;
};

module.exports = Counter;
